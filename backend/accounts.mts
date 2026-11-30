/**
 * Cuentas de usuario: registro, inicio de sesión, perfil y roles (cliente y administrador).
 * Las contraseñas se guardan solo como hash scrypt con sal; la sesión es un token aleatorio que viaja en una cookie
 * httpOnly y del que la base solo guarda el hash.
 * @module
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { InputError } from './compatibility.mjs';

export type Role = 'cliente' | 'administrador';

/** Datos públicos de un usuario; nunca incluye el hash de la contraseña. */
export type User = {
  id: number;
  email: string;
  name: string;
  phone: string | null;
  ruc: string | null;
  businessName: string | null;
  role: Role;
};

/** Falta iniciar sesión o la sesión expiró; la API responde HTTP 401. */
export class UnauthorizedError extends Error {}
/** La sesión no tiene el rol necesario; la API responde HTTP 403. */
export class ForbiddenError extends Error {}

/** Duración de una sesión: 7 días. */
export const SESSION_DAYS = 7;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** RUC peruano: 11 dígitos que empiezan por 10 (persona natural), 15, 17 o 20 (persona jurídica). */
export const RUC = /^(10|15|17|20)\d{9}$/;

/** Hash scrypt con sal aleatoria de 16 bytes, en el formato `scrypt$sal$hash` (hexadecimal). */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${scryptSync(password, salt, 64).toString('hex')}`;
}

/** Compara en tiempo constante una contraseña con un hash de {@link hashPassword}. */
export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  return timingSafeEqual(scryptSync(password, Buffer.from(salt, 'hex'), expected.length), expected);
}

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Texto recortado; vacío o ausente da `null` si es opcional. */
function text(value: unknown, field: string, max: number, required = true): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  const invalid = (value !== undefined && value !== null && typeof value !== 'string') || trimmed.length > max || (required && !trimmed);
  if (invalid) throw new InputError(`Indica ${field} de hasta ${max} caracteres.`);
  return trimmed || null;
}

function password(value: unknown): string {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) throw new InputError('La contraseña debe tener entre 8 y 128 caracteres.');
  return value;
}

function emailAddress(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!EMAIL.test(email) || email.length > 200) throw new InputError('Indica un correo válido.');
  return email;
}

/**
 * Acceso a las tablas `usuario` y `sesion`. Es la única clase que escribe SQL de cuentas.
 */
export class AccountRepository {
  constructor(private readonly db: DatabaseSync) {}

  /**
   * Crea una cuenta de cliente. Exige aceptar la política de privacidad (Ley N.° 29733) y guarda cuándo se aceptó.
   * @throws InputError si los datos son inválidos o el correo ya está registrado.
   */
  register(body: unknown, now = new Date()): User {
    const input = (body ?? {}) as Record<string, unknown>;
    const name = text(input['name'], 'tu nombre', 100)!;
    const email = emailAddress(input['email']);
    const secret = password(input['password']);
    if (input['acceptPrivacy'] !== true) throw new InputError('Debes aceptar la política de privacidad para crear una cuenta.');
    if (this.db.prepare('SELECT 1 FROM usuario WHERE correo = ?').get(email)) throw new InputError('Ya existe una cuenta con ese correo.');
    const at = now.toISOString();
    const { lastInsertRowid } = this.db.prepare(`INSERT INTO usuario (correo, contrasena_hash, nombre, acepta_privacidad_en, creado_en)
      VALUES (?, ?, ?, ?, ?)`).run(email, hashPassword(secret), name, at, at);
    return this.get(Number(lastInsertRowid));
  }

  /**
   * Comprueba correo y contraseña.
   * @throws {@link UnauthorizedError} con el mismo mensaje si el correo no existe o la contraseña no coincide.
   */
  authenticate(body: unknown): User {
    const input = (body ?? {}) as Record<string, unknown>;
    const email = typeof input['email'] === 'string' ? input['email'].trim().toLowerCase() : '';
    const secret = typeof input['password'] === 'string' ? input['password'] : '';
    const row = this.db.prepare('SELECT id, contrasena_hash FROM usuario WHERE correo = ?').get(email) as { id: number; contrasena_hash: string } | undefined;
    if (!row || !secret || secret.length > 128 || !verifyPassword(secret, row.contrasena_hash)) {
      throw new UnauthorizedError('Correo o contraseña incorrectos.');
    }
    return this.get(row.id);
  }

  /** Abre una sesión y devuelve el token para la cookie; en la base solo queda su hash SHA-256. */
  createSession(userId: number, now = new Date()): string {
    const token = randomBytes(32).toString('base64url');
    this.db.prepare('DELETE FROM sesion WHERE expira_en <= ?').run(now.toISOString());
    this.db.prepare('INSERT INTO sesion (token_hash, id_usuario, expira_en) VALUES (?, ?, ?)')
      .run(tokenHash(token), userId, new Date(now.getTime() + SESSION_DAYS * 86_400_000).toISOString());
    return token;
  }

  /** El usuario de una sesión vigente, o `null` si el token no existe o expiró. */
  userForToken(token: string | undefined, now = new Date()): User | null {
    if (!token) return null;
    const row = this.db.prepare('SELECT id_usuario FROM sesion WHERE token_hash = ? AND expira_en > ?')
      .get(tokenHash(token), now.toISOString()) as { id_usuario: number } | undefined;
    return row ? this.get(row.id_usuario) : null;
  }

  /** Cierra la sesión: borra su token. */
  deleteSession(token: string | undefined) {
    if (token) this.db.prepare('DELETE FROM sesion WHERE token_hash = ?').run(tokenHash(token));
  }

  /**
   * Actualiza nombre, teléfono y, opcionalmente, RUC y razón social (deben ir juntos).
   * @throws InputError si algún dato es inválido.
   */
  updateProfile(userId: number, body: unknown): User {
    const input = (body ?? {}) as Record<string, unknown>;
    const name = text(input['name'], 'tu nombre', 100)!;
    const phone = text(input['phone'], 'un teléfono', 20, false);
    if (phone && !/^\+?[\d\s-]{6,20}$/.test(phone)) throw new InputError('El teléfono solo puede tener dígitos, espacios, guiones y un + inicial.');
    const ruc = text(input['ruc'], 'un RUC', 11, false);
    const businessName = text(input['businessName'], 'una razón social', 150, false);
    if (ruc && !RUC.test(ruc)) throw new InputError('El RUC debe tener 11 dígitos y empezar por 10, 15, 17 o 20.');
    if (!ruc !== !businessName) throw new InputError('Indica el RUC y la razón social juntos, o deja ambos vacíos.');
    this.db.prepare('UPDATE usuario SET nombre = ?, telefono = ?, ruc = ?, razon_social = ? WHERE id = ?').run(name, phone, ruc, businessName, userId);
    return this.get(userId);
  }

  /**
   * Crea la cuenta de administrador si no existe, o le da ese rol y la contraseña indicada.
   * Se usa al arrancar con `ADMIN_EMAIL` y `ADMIN_PASSWORD`: no hay registro público de administradores.
   */
  ensureAdmin(email: string, secret: string, now = new Date()): User {
    const address = emailAddress(email);
    const hash = hashPassword(password(secret));
    const existing = this.db.prepare('SELECT id FROM usuario WHERE correo = ?').get(address) as { id: number } | undefined;
    if (existing) {
      this.db.prepare("UPDATE usuario SET rol = 'administrador', contrasena_hash = ? WHERE id = ?").run(hash, existing.id);
      return this.get(existing.id);
    }
    const at = now.toISOString();
    const { lastInsertRowid } = this.db.prepare(`INSERT INTO usuario (correo, contrasena_hash, nombre, rol, acepta_privacidad_en, creado_en)
      VALUES (?, ?, 'Administrador', 'administrador', ?, ?)`).run(address, hash, at, at);
    return this.get(Number(lastInsertRowid));
  }

  private get(id: number): User {
    const row = this.db.prepare('SELECT * FROM usuario WHERE id = ?').get(id) as Record<string, string | number | null>;
    return { id: row['id'] as number, email: row['correo'] as string, name: row['nombre'] as string,
      phone: row['telefono'] as string | null, ruc: row['ruc'] as string | null,
      businessName: row['razon_social'] as string | null, role: row['rol'] as Role };
  }
}
