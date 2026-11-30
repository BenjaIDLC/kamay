/**
 * Acceso a los datos del catálogo (componentes, perfiles de uso y equipos base) guardados en la base de datos.
 * @module
 */
import type { DatabaseSync } from 'node:sqlite';
import { categories, categoryNames, initialComponents, type Category, type Component, type Specs } from './catalog.mjs';
import { initialProfiles, profileIds, type Profile, type ProfileId } from './profiles.mjs';
import { InputError } from './compatibility.mjs';
import { transaction } from './db.mjs';
import { initialBuilds, type Build } from './builds.mjs';

type Row = Record<string, string | number | null>;
type ScalarSpec = Exclude<keyof Specs, 'formFactors' | 'sockets'>;

/** Columna de la tabla `componente` para cada especificación de un solo valor. */
const specColumns: Record<ScalarSpec, string> = {
  socket: 'socket', cores: 'nucleos', threads: 'hilos', watts: 'watts', integratedGraphics: 'graficos_integrados',
  chipset: 'chipset', formFactor: 'formato', memoryType: 'tipo_memoria', capacityGb: 'capacidad_gb', modules: 'modulos',
  speedMts: 'velocidad_mts', vramGb: 'vram_gb', lengthMm: 'largo_mm', recommendedPsuWatts: 'fuente_recomendada_w',
  interface: 'interfaz', certification: 'certificacion', maxGpuLengthMm: 'max_largo_gpu_mm',
  maxCoolerHeightMm: 'max_altura_cooler_mm', heightMm: 'altura_mm',
};
const scalarSpecs = Object.keys(specColumns) as ScalarSpec[];
/** Especificaciones de varios valores y su `tipo` en la tabla `componente_soporte`. */
const supportTypes = { formFactors: 'formato', sockets: 'socket' } as const;

/**
 * Lee el catálogo de la base de datos y lo mantiene en memoria: el motor de compatibilidad lo recorre completo en
 * cada validación. Después de modificar el catálogo hay que llamar a {@link CatalogRepository.reload}.
 */
export class CatalogRepository {
  private parts: Component[] = [];
  private everything: (Component & { active: boolean })[] = [];
  private byId = new Map<string, Component>();
  private profileList: Profile[] = [];
  private buildList: Build[] = [];

  constructor(private readonly db: DatabaseSync) {
    this.reload();
  }

  /** Vuelve a leer el catálogo de la base de datos. */
  reload() {
    const supports = new Map<string, Row[]>();
    for (const row of this.all('SELECT id_componente, tipo, valor FROM componente_soporte ORDER BY rowid')) {
      supports.set(row['id_componente'] as string, [...supports.get(row['id_componente'] as string) ?? [], row]);
    }
    const uses = new Map<string, ProfileId[]>();
    for (const row of this.all('SELECT id_componente, id_perfil FROM componente_perfil ORDER BY rowid')) {
      uses.set(row['id_componente'] as string, [...uses.get(row['id_componente'] as string) ?? [], row['id_perfil'] as ProfileId]);
    }
    this.everything = this.all(`
      SELECT c.*, m.nombre AS marca FROM componente c
      JOIN marca m ON m.id = c.id_marca JOIN categoria k ON k.id = c.id_categoria
      ORDER BY k.orden, c.rowid`).map(row => ({
      ...toComponent(row, supports.get(row['id'] as string) ?? [], uses.get(row['id'] as string) ?? []), active: row['activo'] === 1 }));
    this.parts = this.everything.filter(part => part.active).map(({ active: _, ...part }) => part);
    this.byId = new Map(this.parts.map(part => [part.id, part]));

    this.profileList = this.all('SELECT * FROM perfil_uso ORDER BY rowid').map(row => ({
      id: row['id'] as ProfileId, name: row['nombre'] as string, software: row['software'] as string,
      description: row['descripcion'] as string, minRamGb: row['min_ram_gb'] as number,
      minStorageGb: row['min_almacenamiento_gb'] as number, minCores: row['min_nucleos'] as number | null,
      needsGpu: row['necesita_gpu'] === 1, minVramGb: row['min_vram_gb'] as number | null,
    }));

    const buildParts = new Map<string, string[]>();
    for (const row of this.all(`
      SELECT e.id_equipo, e.id_componente FROM equipo_base_componente e
      JOIN componente c ON c.id = e.id_componente JOIN categoria k ON k.id = c.id_categoria ORDER BY k.orden`)) {
      buildParts.set(row['id_equipo'] as string, [...buildParts.get(row['id_equipo'] as string) ?? [], row['id_componente'] as string]);
    }
    // Un equipo base con alguna pieza desactivada deja de ofrecerse.
    this.buildList = this.all('SELECT * FROM equipo_base ORDER BY orden')
      .map(row => ({ id: row['id'] as string, name: row['nombre'] as string, tagline: row['lema'] as string,
        profileId: row['id_perfil'] as ProfileId, componentIds: buildParts.get(row['id'] as string) ?? [] }))
      .filter(build => build.componentIds.every(id => this.byId.has(id)));
  }

  /** Componentes activos, ordenados por categoría. */
  components(): Component[] {
    return this.parts;
  }

  /** Busca un componente activo; `undefined` si no existe o está desactivado. */
  find(id: string): Component | undefined {
    return this.byId.get(id);
  }

  /** Los perfiles de uso. */
  profiles(): Profile[] {
    return this.profileList;
  }

  /** Busca un perfil; `null` si no existe o no se eligió. */
  profile(id: string | null | undefined): Profile | null {
    return this.profileList.find(profile => profile.id === id) ?? null;
  }

  /** Equipos base cuyas piezas siguen activas. */
  builds(): Build[] {
    return this.buildList;
  }

  /** Todos los componentes, también los desactivados, con su estado `active` (vista del administrador). */
  adminComponents(): (Component & { active: boolean })[] {
    return this.everything;
  }

  /**
   * Crea un componente o, con `id`, reemplaza sus datos. Revisa que tenga las especificaciones que el motor necesita
   * para su categoría y recarga el catálogo, así el motor usa los datos nuevos en la siguiente validación.
   * @throws InputError si los datos son inválidos, el identificador ya existe o el componente no existe.
   */
  saveComponent(body: unknown, id?: string): Component {
    const part = parseComponent(body, id);
    const exists = this.db.prepare('SELECT 1 FROM componente WHERE id = ?').get(part.id);
    if (id && !exists) throw new InputError('El componente no existe.');
    if (!id && exists) throw new InputError('Ya existe un componente con ese identificador.');
    if (id && part.category !== (this.db.prepare('SELECT id_categoria AS c FROM componente WHERE id = ?').get(id) as Row)['c']) {
      throw new InputError('No se puede cambiar la categoría de un componente: crea uno nuevo.');
    }
    const duplicate = this.db.prepare(`SELECT c.id FROM componente c JOIN marca m ON m.id = c.id_marca
      WHERE m.nombre = ? AND c.nombre = ? AND c.id <> ?`).get(part.brand, part.name, part.id);
    if (duplicate) throw new InputError(`Ya existe ${part.brand} ${part.name} en el catálogo.`);
    transaction(this.db, () => {
      this.db.prepare('INSERT INTO marca (nombre) VALUES (?) ON CONFLICT (nombre) DO NOTHING').run(part.brand);
      const brand = (this.db.prepare('SELECT id FROM marca WHERE nombre = ?').get(part.brand) as Row)['id'];
      const specs = scalarSpecs.map(key => {
        const value = part.specs[key];
        return typeof value === 'boolean' ? Number(value) : value ?? null;
      });
      if (id) {
        this.db.prepare(`UPDATE componente SET id_marca = ?, nombre = ?, precio = ?, justificacion = ?,
          ${scalarSpecs.map(key => `${specColumns[key]} = ?`).join(', ')} WHERE id = ?`)
          .run(brand, part.name, part.price, part.rationale, ...specs, id);
        this.db.prepare('DELETE FROM componente_soporte WHERE id_componente = ?').run(id);
        this.db.prepare('DELETE FROM componente_perfil WHERE id_componente = ?').run(id);
      } else {
        this.db.prepare(`INSERT INTO componente (id, id_categoria, id_marca, nombre, precio, justificacion,
          ${scalarSpecs.map(key => specColumns[key]).join(', ')}) VALUES (${Array(6 + scalarSpecs.length).fill('?').join(', ')})`)
          .run(part.id, part.category, brand, part.name, part.price, part.rationale, ...specs);
      }
      insertRelations(this.db, part);
    });
    this.reload();
    return part;
  }

  /**
   * Activa o desactiva un componente (nunca se borra: los pedidos lo referencian). Un equipo base con una pieza
   * desactivada deja de ofrecerse.
   * @throws InputError si el componente no existe.
   */
  setActive(id: string, active: boolean) {
    const { changes } = this.db.prepare('UPDATE componente SET activo = ? WHERE id = ?').run(active ? 1 : 0, id);
    if (!changes) throw new InputError('El componente no existe.');
    this.reload();
  }

  private all(sql: string) {
    return this.db.prepare(sql).all() as Row[];
  }
}

function toComponent(row: Row, supports: Row[], uses: ProfileId[]): Component {
  const specs: Specs = {};
  for (const key of scalarSpecs) {
    const value = row[specColumns[key]];
    if (value !== null) Object.assign(specs, { [key]: key === 'integratedGraphics' ? value === 1 : value });
  }
  for (const [key, type] of Object.entries(supportTypes)) {
    const values = supports.filter(support => support['tipo'] === type).map(support => support['valor'] as string);
    if (values.length) Object.assign(specs, { [key]: values });
  }
  return { id: row['id'] as string, category: row['id_categoria'] as Component['category'], brand: row['marca'] as string,
    name: row['nombre'] as string, price: row['precio'] as number, uses, rationale: row['justificacion'] as string, specs };
}

/** Inserta las categorías, los perfiles, los productos y los equipos base iniciales en una base vacía. */
export function seedCatalog(db: DatabaseSync) {
  const insertCategory = db.prepare('INSERT INTO categoria (id, nombre, orden) VALUES (?, ?, ?)');
  categories.forEach((id, index) => insertCategory.run(id, categoryNames[id], index + 1));

  const insertProfile = db.prepare(`INSERT INTO perfil_uso (id, nombre, software, descripcion, min_ram_gb,
    min_almacenamiento_gb, min_nucleos, necesita_gpu, min_vram_gb) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const p of initialProfiles) {
    insertProfile.run(p.id, p.name, p.software, p.description, p.minRamGb, p.minStorageGb, p.minCores, p.needsGpu ? 1 : 0, p.minVramGb);
  }

  const insertBrand = db.prepare('INSERT INTO marca (nombre) VALUES (?) ON CONFLICT (nombre) DO NOTHING');
  const brandId = db.prepare('SELECT id FROM marca WHERE nombre = ?');
  const insertComponent = db.prepare(`INSERT INTO componente (id, id_categoria, id_marca, nombre, precio, justificacion,
    ${scalarSpecs.map(key => specColumns[key]).join(', ')}) VALUES (${Array(6 + scalarSpecs.length).fill('?').join(', ')})`);
  for (const part of initialComponents) {
    insertBrand.run(part.brand);
    const brand = (brandId.get(part.brand) as Row)['id'];
    const specs = scalarSpecs.map(key => {
      const value = part.specs[key];
      return typeof value === 'boolean' ? Number(value) : value ?? null;
    });
    insertComponent.run(part.id, part.category, brand, part.name, part.price, part.rationale, ...specs);
    insertRelations(db, part);
  }

  const insertBuild = db.prepare('INSERT INTO equipo_base (id, nombre, lema, id_perfil, orden) VALUES (?, ?, ?, ?, ?)');
  const insertBuildPart = db.prepare('INSERT INTO equipo_base_componente (id_equipo, id_componente) VALUES (?, ?)');
  initialBuilds.forEach((build, index) => {
    insertBuild.run(build.id, build.name, build.tagline, build.profileId, index + 1);
    for (const id of build.componentIds) insertBuildPart.run(build.id, id);
  });
}

function insertRelations(db: DatabaseSync, part: Component) {
  const insertSupport = db.prepare('INSERT INTO componente_soporte (id_componente, tipo, valor) VALUES (?, ?, ?)');
  const insertUse = db.prepare('INSERT INTO componente_perfil (id_componente, id_perfil) VALUES (?, ?)');
  for (const [key, type] of Object.entries(supportTypes)) {
    for (const value of part.specs[key as keyof typeof supportTypes] ?? []) insertSupport.run(part.id, type, value);
  }
  for (const use of part.uses) insertUse.run(part.id, use);
}

/** Especificaciones de cada categoría; las marcadas en `required` las usa el motor de compatibilidad. */
export const categorySpecs: Record<Category, { required: (keyof Specs)[]; optional: (keyof Specs)[] }> = {
  cpu: { required: ['socket', 'cores', 'threads', 'watts', 'integratedGraphics'], optional: [] },
  motherboard: { required: ['socket', 'formFactor', 'memoryType'], optional: ['chipset'] },
  ram: { required: ['memoryType', 'capacityGb'], optional: ['modules', 'speedMts'] },
  gpu: { required: ['vramGb', 'lengthMm', 'watts', 'recommendedPsuWatts'], optional: [] },
  storage: { required: ['capacityGb'], optional: ['interface'] },
  psu: { required: ['watts'], optional: ['certification'] },
  case: { required: ['formFactors', 'maxGpuLengthMm', 'maxCoolerHeightMm'], optional: [] },
  cooler: { required: ['sockets', 'heightMm'], optional: [] },
};
const stringSpecs = new Set<keyof Specs>(['socket', 'chipset', 'formFactor', 'memoryType', 'interface', 'certification']);
const listSpecs = new Set<keyof Specs>(['formFactors', 'sockets']);

/**
 * Revisa los datos de un componente que envía el administrador.
 * @throws InputError con el primer problema encontrado.
 */
export function parseComponent(body: unknown, fixedId?: string): Component {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new InputError('Envía los datos del componente.');
  const input = body as Record<string, unknown>;
  const str = (key: string, label: string, max: number) => {
    const value = typeof input[key] === 'string' ? (input[key] as string).trim() : '';
    if (!value || value.length > max) throw new InputError(`Indica ${label} (hasta ${max} caracteres).`);
    return value;
  };
  const id = fixedId ?? str('id', 'el identificador', 60);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) throw new InputError('El identificador solo admite minúsculas, números y guiones (p. ej. ryzen5-9600x).');
  const category = input['category'] as Category;
  if (!categories.includes(category)) throw new InputError('Categoría inválida.');
  const price = input['price'];
  if (typeof price !== 'number' || !Number.isInteger(price) || price <= 0 || price > 100_000) throw new InputError('El precio debe ser un número entero de soles entre 1 y 100 000.');
  const uses = input['uses'] ?? [];
  if (!Array.isArray(uses) || !uses.every(use => profileIds.some(p => p === use)) || new Set(uses).size !== uses.length) throw new InputError('Usos inválidos.');
  const raw = (input['specs'] ?? {}) as Record<string, unknown>;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new InputError('Especificaciones inválidas.');
  const { required, optional } = categorySpecs[category];
  const specs: Specs = {};
  for (const key of [...required, ...optional]) {
    const value = raw[key];
    const missing = value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);
    if (missing) {
      if (required.includes(key)) throw new InputError(`Falta la especificación «${key}», que el motor necesita para ${categoryNames[category].toLowerCase()}.`);
      continue;
    }
    if (key === 'integratedGraphics') {
      if (typeof value !== 'boolean') throw new InputError('integratedGraphics debe ser sí o no.');
    } else if (listSpecs.has(key)) {
      if (!Array.isArray(value) || !value.every(item => typeof item === 'string' && item.trim() && item.length <= 30)) throw new InputError(`${key} debe ser una lista de textos.`);
    } else if (stringSpecs.has(key)) {
      if (typeof value !== 'string' || value.trim().length > 40) throw new InputError(`${key} debe ser un texto de hasta 40 caracteres.`);
    } else if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0 || value > 100_000) {
      throw new InputError(`${key} debe ser un número entero positivo.`);
    }
    Object.assign(specs, { [key]: Array.isArray(value) ? [...new Set(value.map(item => (item as string).trim()))]
      : typeof value === 'string' ? value.trim() : value });
  }
  return { id, category, brand: str('brand', 'la marca', 60), name: str('name', 'el nombre', 120), price,
    uses: uses as ProfileId[], rationale: str('rationale', 'la justificación técnica', 600), specs };
}

let active: CatalogRepository | null = null;

/** Define el catálogo que usan el motor, el asesor y la API. Se llama una vez al crear la aplicación. */
export function useCatalog(repository: CatalogRepository) {
  active = repository;
}

/** El catálogo activo. */
export function catalog(): CatalogRepository {
  if (!active) throw new Error('Catálogo no inicializado: llama a useCatalog() al crear la aplicación.');
  return active;
}
