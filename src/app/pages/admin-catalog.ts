import { CurrencyPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { disabled, form, FormField, FormRoot, max, maxLength, min, pattern, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { Api, errorMessage, type AdminPart, type Category, type CategorySpecs, type ProfileId } from '../core/api';
import { CatalogStore } from '../core/catalog-store';

/** Especificaciones que se escriben como texto o número (los gráficos integrados son una casilla aparte). */
const specLabels = {
  socket: 'Socket', cores: 'Núcleos', threads: 'Hilos', watts: 'Potencia (W)', chipset: 'Chipset', formFactor: 'Formato de placa',
  memoryType: 'Tipo de memoria', capacityGb: 'Capacidad (GB)', modules: 'Módulos', speedMts: 'Velocidad (MT/s)', vramGb: 'VRAM (GB)',
  lengthMm: 'Largo (mm)', recommendedPsuWatts: 'Fuente recomendada (W)', interface: 'Interfaz', certification: 'Certificación',
  formFactors: 'Formatos de placa admitidos', maxGpuLengthMm: 'Largo máximo de GPU (mm)', maxCoolerHeightMm: 'Altura máxima de cooler (mm)',
  sockets: 'Sockets compatibles', heightMm: 'Altura (mm)',
} as const;
type SpecKey = keyof typeof specLabels;
const textSpecs = new Set<string>(['socket', 'chipset', 'formFactor', 'memoryType', 'interface', 'certification']);
const listSpecs = new Set<string>(['formFactors', 'sockets']);
const profileIds: ProfileId[] = ['diseno', 'render_cpu', 'render_gpu', 'gaming'];

type Draft = {
  id: string; category: Category; brand: string; name: string; price: number; rationale: string;
  integratedGraphics: boolean; uses: Record<ProfileId, boolean>; specs: Record<SpecKey, string>;
};

function emptyDraft(category: Category = 'cpu'): Draft {
  return {
    id: '', category, brand: '', name: '', price: 0, rationale: '', integratedGraphics: false,
    uses: { diseno: false, render_cpu: false, render_gpu: false, gaming: false },
    specs: Object.fromEntries(Object.keys(specLabels).map(key => [key, ''])) as Record<SpecKey, string>,
  };
}

@Component({
  selector: 'app-admin-catalog',
  imports: [CurrencyPipe, FormField, FormRoot],
  template: `
    <div class="container page-head">
      <h1>Catálogo</h1>
      <p class="lead">Crea, edita y desactiva componentes. El motor de compatibilidad usa los cambios en la siguiente validación; un componente desactivado deja de ofrecerse, y también los equipos base que lo usan.</p>
    </div>
    <div class="container layout">
      <section class="card editor" aria-labelledby="editor-title">
        <h2 id="editor-title" class="title" tabindex="-1">{{ editing() ? 'Editar componente' : 'Nuevo componente' }}</h2>
        <form [formRoot]="draft" class="stack">
          <div class="field">
            <label for="category">Categoría</label>
            <select id="category" class="input" [formField]="draft.category">
              @for (item of catalog.categories(); track item.id) { <option [value]="item.id">{{ item.name }}</option> }
            </select>
            @if (editing()) { <p class="small muted">La categoría no se cambia al editar.</p> }
          </div>
          @if (!editing()) {
            <div class="field">
              <label for="id">Identificador</label>
              <input id="id" class="input" aria-describedby="id-hint" [formField]="draft.id">
              <p id="id-hint" class="small muted">Minúsculas, números y guiones; no se puede cambiar. Ej.: ryzen5-9600x</p>
              @if (draft.id().touched() && draft.id().invalid()) { <p class="field-error">Usa solo minúsculas, números y guiones.</p> }
            </div>
          }
          <div class="pair">
            <div class="field">
              <label for="brand">Marca</label>
              <input id="brand" class="input" [formField]="draft.brand">
              @if (draft.brand().touched() && draft.brand().invalid()) { <p class="field-error">Indica la marca.</p> }
            </div>
            <div class="field">
              <label for="price">Precio (S/)</label>
              <input id="price" class="input" type="number" [formField]="draft.price">
              @if (draft.price().touched() && draft.price().invalid()) { <p class="field-error">Entre 1 y 100 000.</p> }
            </div>
          </div>
          <div class="field">
            <label for="name">Nombre</label>
            <input id="name" class="input" [formField]="draft.name">
            @if (draft.name().touched() && draft.name().invalid()) { <p class="field-error">Indica el nombre del producto.</p> }
          </div>
          <div class="field">
            <label for="rationale">Justificación técnica</label>
            <textarea id="rationale" class="input" rows="3" [formField]="draft.rationale"></textarea>
            @if (draft.rationale().touched() && draft.rationale().invalid()) { <p class="field-error">Explica por qué está en el catálogo (hasta 600 caracteres).</p> }
          </div>
          <fieldset class="group">
            <legend>Especificaciones de {{ catalog.categoryName(draft.category().value()) }}</legend>
            <div class="specs">
              @for (spec of specFields(); track spec.key) {
                <div class="field">
                  <label [for]="'spec-' + spec.key">{{ spec.label }}@if (!spec.required) { <span class="muted"> (opcional)</span> }</label>
                  <input [id]="'spec-' + spec.key" class="input" [attr.inputmode]="spec.numeric ? 'numeric' : null"
                    [attr.aria-describedby]="spec.list ? 'list-hint' : null" [formField]="draft.specs[spec.key]">
                  @if (draft.specs[spec.key]().touched() && draft.specs[spec.key]().invalid()) {
                    <p class="field-error">{{ spec.numeric ? 'Número entero positivo.' : 'Campo obligatorio para el motor.' }}</p>
                  }
                </div>
              }
            </div>
            @if (draft.category().value() === 'cpu') {
              <label class="check"><input type="checkbox" [formField]="draft.integratedGraphics"> Tiene gráficos integrados</label>
            }
            @if (hasList()) { <p id="list-hint" class="small muted">En las listas, separa los valores con comas. Ej.: ATX, Micro-ATX</p> }
          </fieldset>
          <fieldset class="group">
            <legend>Recomendado para <span class="muted">(opcional)</span></legend>
            <div class="uses">
              @for (profile of catalog.profiles(); track profile.id) {
                <label class="check"><input type="checkbox" [formField]="draft.uses[profile.id]"> {{ profile.name }}</label>
              }
            </div>
          </fieldset>
          @if (message(); as text) { <div class="notice" [class.notice--error]="failed()" [class.notice--ok]="!failed()" role="status"><p>{{ text }}</p></div> }
          <button type="submit" class="btn btn--primary btn--block" [disabled]="saving()">{{ saving() ? 'Guardando…' : editing() ? 'Guardar cambios' : 'Crear componente' }}</button>
          @if (editing()) { <button type="button" class="btn btn--block" (click)="startNew()">Cancelar edición</button> }
        </form>
      </section>

      <section class="list" aria-labelledby="list-title">
        <h2 id="list-title" class="visually-hidden">Componentes</h2>
        <div class="chips" role="group" aria-label="Filtrar por categoría">
          <button type="button" class="chip" [attr.aria-pressed]="filter() === null" (click)="filter.set(null)">Todas</button>
          @for (item of catalog.categories(); track item.id) {
            <button type="button" class="chip" [attr.aria-pressed]="filter() === item.id" (click)="filter.set(item.id)">{{ item.name }}</button>
          }
        </div>
        @if (admin.isLoading() && !admin.hasValue()) {
          <p role="status">Cargando componentes…</p>
        } @else if (admin.error()) {
          <div class="notice notice--error" role="alert"><p>No se pudo cargar el catálogo.</p></div>
        } @else {
          <p class="small muted" role="status">{{ visible().length }} componentes · {{ inactiveCount() }} desactivados en total</p>
          <div class="table-wrap">
            <table>
              <caption class="visually-hidden">Componentes del catálogo</caption>
              <thead><tr><th scope="col">Componente</th><th scope="col">Categoría</th><th scope="col" class="num">Precio</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
              <tbody>
                @for (part of visible(); track part.id) {
                  <tr [class.is-inactive]="!part.active">
                    <td><strong>{{ part.brand }} {{ part.name }}</strong><br><span class="small muted">{{ part.id }}</span></td>
                    <td>{{ catalog.categoryName(part.category) }}</td>
                    <td class="num">{{ part.price | currency: 'PEN' : 'symbol-narrow' : '1.0-0' }}</td>
                    <td>{{ part.active ? 'Activo' : 'Desactivado' }}</td>
                    <td>
                      <div class="row-actions">
                        <button type="button" class="btn btn--small" (click)="edit(part)">Editar<span class="visually-hidden"> {{ part.name }}</span></button>
                        <button type="button" class="btn btn--small" (click)="toggle(part)">{{ part.active ? 'Desactivar' : 'Activar' }}<span class="visually-hidden"> {{ part.name }}</span></button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>
  `,
  styles: `
    .layout { display: grid; gap: 24px; padding-bottom: 64px; align-items: start; }
    @media (min-width: 1100px) { .layout { grid-template-columns: 440px minmax(0, 1fr); } }
    .editor { scroll-margin-top: 88px; }
    .title { font-size: 1.25rem; margin: 0; }
    .stack { display: grid; gap: 14px; }
    .pair { display: grid; gap: 12px; grid-template-columns: 1fr 140px; }
    .group { border: 1px solid var(--line-strong); border-radius: var(--radius-sm); padding: 12px 16px 16px; margin: 0; display: grid; gap: 12px; }
    .group legend { font-weight: 700; font-size: 0.875rem; padding: 0 6px; }
    .specs { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); }
    .uses { display: grid; gap: 8px; grid-template-columns: 1fr 1fr; }
    .group p { margin: 0; }
    .list { display: grid; gap: 12px; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; min-width: 640px; border: 1px solid var(--line); }
    th, td { text-align: left; padding: 10px 12px; border: 1px solid var(--line); vertical-align: middle; }
    thead th { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.06em; background: var(--surface); }
    .num { text-align: right; white-space: nowrap; }
    .row-actions { display: grid; gap: 8px; min-width: 120px; }
    .is-inactive td { color: var(--muted); background: var(--surface); }
  `,
})
export default class AdminCatalog {
  protected readonly catalog = inject(CatalogStore);
  private readonly api = inject(Api);
  protected readonly admin = httpResource<{ components: AdminPart[]; categorySpecs: CategorySpecs }>(() => '/api/admin/components');
  protected readonly filter = signal<Category | null>(null);
  protected readonly editing = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly failed = signal(false);

  private readonly parts = computed(() => (this.admin.hasValue() ? this.admin.value().components : []));
  protected readonly visible = computed(() => this.parts().filter(part => !this.filter() || part.category === this.filter()));
  protected readonly inactiveCount = computed(() => this.parts().filter(part => !part.active).length);

  private readonly model = signal<Draft>(emptyDraft());
  private readonly rules = computed(() => this.admin.hasValue() ? this.admin.value().categorySpecs[this.model().category] : { required: [], optional: [] });
  /** Campos de especificación de la categoría elegida, sin los gráficos integrados (van como casilla). */
  protected readonly specFields = computed(() => {
    const { required: needed, optional } = this.rules();
    return [...needed, ...optional].filter((key): key is SpecKey => key in specLabels).map(key => ({
      key, label: specLabels[key], required: needed.includes(key), list: listSpecs.has(key), numeric: !textSpecs.has(key) && !listSpecs.has(key),
    }));
  });
  protected readonly hasList = computed(() => this.specFields().some(spec => spec.list));

  protected readonly draft = form(this.model, path => {
    disabled(path.category, () => this.editing() !== null);
    required(path.id, { when: () => !this.editing() });
    pattern(path.id, /^([a-z0-9]+(-[a-z0-9]+)*)?$/);
    maxLength(path.id, 60);
    required(path.brand);
    maxLength(path.brand, 60);
    required(path.name);
    maxLength(path.name, 120);
    required(path.price);
    min(path.price, 1);
    max(path.price, 100_000);
    required(path.rationale);
    maxLength(path.rationale, 600);
    for (const key of Object.keys(specLabels) as SpecKey[]) {
      required(path.specs[key], { when: () => this.rules().required.includes(key) });
      if (!textSpecs.has(key) && !listSpecs.has(key)) pattern(path.specs[key], /^(\d{1,6})?$/);
    }
  }, { submission: { action: async field => { await this.save(field().value()); return undefined; } } });

  protected edit(part: AdminPart) {
    const draft = emptyDraft(part.category);
    for (const [key, value] of Object.entries(part.specs)) {
      if (key in specLabels) draft.specs[key as SpecKey] = Array.isArray(value) ? value.join(', ') : String(value);
    }
    this.model.set({ ...draft, id: part.id, brand: part.brand, name: part.name, price: part.price, rationale: part.rationale,
      integratedGraphics: part.specs['integratedGraphics'] === true,
      uses: Object.fromEntries(profileIds.map(id => [id, part.uses.includes(id)])) as Draft['uses'] });
    this.editing.set(part.id);
    this.message.set(null);
    // Lleva el foco (y la vista) al formulario: la tabla es larga.
    document.querySelector('.editor')?.scrollIntoView({ block: 'start' });
    document.getElementById('editor-title')?.focus({ preventScroll: true });
  }

  protected startNew() {
    this.editing.set(null);
    this.model.set(emptyDraft(this.model().category));
    this.message.set(null);
  }

  protected async toggle(part: AdminPart) {
    this.message.set(null);
    try {
      await firstValueFrom(this.api.setComponentActive(part.id, !part.active));
      this.refresh();
      this.failed.set(false);
      this.message.set(`${part.brand} ${part.name} ${part.active ? 'desactivado' : 'activado'}.`);
    } catch (error) {
      this.failed.set(true);
      this.message.set(errorMessage(error));
    }
  }

  private async save(value: Draft) {
    const specs: Record<string, unknown> = {};
    for (const { key } of this.specFields()) {
      const raw = value.specs[key].trim();
      if (!raw) continue;
      specs[key] = listSpecs.has(key) ? raw.split(',').map(item => item.trim()).filter(Boolean) : textSpecs.has(key) ? raw : Number(raw);
    }
    if (value.category === 'cpu') specs['integratedGraphics'] = value.integratedGraphics;
    const editing = this.editing();
    this.saving.set(true);
    this.message.set(null);
    try {
      const saved = await firstValueFrom(this.api.saveComponent({
        id: editing ?? value.id.trim(), category: value.category, brand: value.brand.trim(), name: value.name.trim(), price: value.price,
        rationale: value.rationale.trim(), uses: profileIds.filter(id => value.uses[id]), specs,
      }, editing !== null));
      this.refresh();
      this.failed.set(false);
      this.message.set(`${saved.brand} ${saved.name} ${editing ? 'actualizado' : 'creado'}. El motor ya usa estos datos.`);
      if (!editing) this.model.set(emptyDraft(value.category));
    } catch (error) {
      this.failed.set(true);
      this.message.set(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  /** Recarga la lista del administrador y el catálogo público que usan las demás páginas. */
  private refresh() {
    this.admin.reload();
    this.catalog.resource.reload();
  }
}
