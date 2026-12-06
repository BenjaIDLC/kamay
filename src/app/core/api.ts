/**
 * Tipos compartidos con la API y cliente HTTP del frontend.
 * @module
 */
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';

export type Category = 'cpu' | 'motherboard' | 'ram' | 'gpu' | 'storage' | 'psu' | 'case' | 'cooler';
export type ProfileId = 'diseno' | 'render_cpu' | 'render_gpu' | 'gaming';
export type CheckStatus = 'ok' | 'advertencia' | 'bloqueo' | 'pendiente' | 'no_aplica';
export type ConfigurationStatus = 'incompleta' | 'no_valida' | 'valida';

export interface Part {
  id: string;
  category: Category;
  brand: string;
  name: string;
  price: number;
  uses: ProfileId[];
  rationale: string;
  specs: Record<string, string | number | boolean | string[]>;
}

export interface Profile {
  id: ProfileId;
  name: string;
  software: string;
  description: string;
  minRamGb: number;
  minStorageGb: number;
  minCores: number | null;
  needsGpu: boolean;
  minVramGb: number | null;
}

export interface Catalog {
  currency: 'PEN';
  categories: { id: Category; name: string }[];
  profiles: Profile[];
  components: Part[];
}

export interface Check {
  id: string;
  name: string;
  status: CheckStatus;
  message: string;
  parts: Category[];
}

export interface ConfigurationInput {
  componentIds: string[];
  profileId: ProfileId | null;
  budget: number | null;
}

export interface Validation {
  componentIds: string[];
  profileId: ProfileId | null;
  status: ConfigurationStatus;
  missing: Category[];
  checks: Check[];
  total: number;
  budget: { amount: number; within: boolean; difference: number } | null;
  recommended: boolean;
  parts: Part[];
  conflicts?: Record<string, string[]>;
}

export interface Build {
  id: string;
  name: string;
  tagline: string;
  profileId: ProfileId;
  validation: Validation;
}

export type Stage = 'pagado' | 'ensamblaje' | 'control_calidad' | 'enviado' | 'entregado';

export type Role = 'cliente' | 'administrador';

export interface User {
  id: number;
  email: string;
  name: string;
  phone: string | null;
  ruc: string | null;
  businessName: string | null;
  role: Role;
}

export interface Invoice {
  type: 'boleta' | 'factura';
  ruc: string | null;
  businessName: string | null;
}

/** Especificaciones que pide cada categoría; las `required` las usa el motor de compatibilidad. */
export type CategorySpecs = Record<Category, { required: string[]; optional: string[] }>;

/** Componente en la vista del administrador: incluye los desactivados. */
export interface AdminPart extends Part {
  active: boolean;
}

export interface Order {
  id: string;
  createdAt: string;
  customer: { name: string; email: string };
  invoice: Invoice;
  registered: boolean;
  profileId: ProfileId | null;
  componentIds: string[];
  items: { id: string; category: Category; name: string; price: number }[];
  total: number;
  stage: Stage;
  history: { stage: Stage; at: string }[];
}

/** Hoja del Libro de Reclamaciones. */
export interface Complaint {
  id: number;
  code: string;
  type: 'reclamo' | 'queja';
  name: string;
  documentType: 'DNI' | 'CE' | 'Pasaporte';
  documentNumber: string;
  phone: string;
  email: string;
  address: string;
  guardian: string | null;
  itemType: 'producto' | 'servicio';
  itemDescription: string;
  amount: number;
  orderCode: string | null;
  detail: string;
  request: string;
  status: 'pendiente' | 'respondida';
  response: string | null;
  createdAt: string;
  respondedAt: string | null;
}

export type ComplaintInput = Pick<Complaint, 'type' | 'name' | 'documentType' | 'documentNumber' | 'phone' | 'email' | 'address' |
  'itemType' | 'itemDescription' | 'amount' | 'detail' | 'request'> & { minor: boolean; guardian: string; orderCode: string };

/** Indicadores del panel del administrador (montos en soles, IGV incluido). */
export interface Dashboard {
  orders: number;
  revenue: number;
  averageTicket: number;
  inProgress: number;
  months: { month: string; orders: number; revenue: number }[];
  stages: { stage: Stage; orders: number }[];
  profiles: { profileId: ProfileId | null; orders: number; revenue: number }[];
  categories: { category: Category; units: number; revenue: number }[];
  topProducts: { id: string; name: string; units: number; revenue: number }[];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  /** Firma que el servidor pone a cada respuesta del asesor; sin ella no acepta el historial. */
  signature?: string;
}

export interface Proposal extends ConfigurationInput {
  status: ConfigurationStatus;
  total: number;
  recommended: boolean;
}

export const stageNames: Record<Stage, string> = {
  pagado: 'Pago confirmado', ensamblaje: 'Ensamblaje', control_calidad: 'Control de calidad', enviado: 'Enviado', entregado: 'Entregado',
};

/** Convierte un error HTTP en un mensaje en español para mostrar al usuario. */
export function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'No se pudo conectar con el servidor de Kamay. ¿Está corriendo la API?';
    if (typeof error.error?.error === 'string') return error.error.error;
    // The API always answers with a JSON error; a bare 5xx comes from the dev proxy when the API is down.
    if (error.status >= 500) return 'No se pudo conectar con el servidor de Kamay. ¿Está corriendo la API (npm run api:start)?';
  }
  return 'Ocurrió un error inesperado.';
}

/** Cliente de la API REST de Kamay: un método por endpoint. */
@Service()
export class Api {
  private readonly http = inject(HttpClient);

  catalog() {
    return this.http.get<Catalog>('/api/catalog');
  }

  builds() {
    return this.http.get<{ builds: Build[] }>('/api/builds');
  }

  validate(input: ConfigurationInput) {
    return this.http.post<Validation>('/api/configurations/validate', input);
  }

  advise(messages: ChatMessage[], context: ConfigurationInput | null, proposal: ConfigurationInput | null) {
    return this.http.post<{ reply: string; proposal: Proposal | null; signature: string }>('/api/advice', { messages, context, proposal });
  }

  orders() {
    return this.http.get<{ orders: Order[] }>('/api/orders');
  }

  order(id: string) {
    return this.http.get<Order>(`/api/orders/${encodeURIComponent(id)}`);
  }

  createOrder(input: ConfigurationInput & { customer: { name: string; email: string }; invoice: Invoice }) {
    return this.http.post<Order>('/api/orders', input);
  }

  advanceOrder(id: string) {
    return this.http.post<Order>(`/api/orders/${encodeURIComponent(id)}/advance`, {});
  }

  me() {
    return this.http.get<{ user: User | null }>('/api/auth/me');
  }

  register(input: { name: string; email: string; password: string; acceptPrivacy: boolean }) {
    return this.http.post<{ user: User }>('/api/auth/register', input);
  }

  login(input: { email: string; password: string }) {
    return this.http.post<{ user: User }>('/api/auth/login', input);
  }

  logout() {
    return this.http.post<void>('/api/auth/logout', {});
  }

  updateProfile(input: { name: string; phone: string; ruc: string; businessName: string }) {
    return this.http.put<{ user: User }>('/api/account', input);
  }

  saveComponent(part: Omit<Part, 'specs'> & { specs: Record<string, unknown> }, editing: boolean) {
    return editing ? this.http.put<Part>(`/api/admin/components/${encodeURIComponent(part.id)}`, part)
      : this.http.post<Part>('/api/admin/components', part);
  }

  setComponentActive(id: string, active: boolean) {
    return this.http.put<void>(`/api/admin/components/${encodeURIComponent(id)}/active`, { active });
  }

  createComplaint(input: ComplaintInput) {
    return this.http.post<{ code: string; token: string }>('/api/complaints', input);
  }

  respondComplaint(id: number, response: string) {
    return this.http.put<Complaint>(`/api/admin/complaints/${id}/response`, { response });
  }
}
