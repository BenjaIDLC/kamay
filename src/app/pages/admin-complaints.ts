import { CurrencyPipe, DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { afterNextRender, Component, computed, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { form, FormField, FormRoot, maxLength, minLength, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api, errorMessage, type Complaint } from '../core/api';

@Component({
  selector: 'app-admin-complaints',
  imports: [CurrencyPipe, DatePipe, FormField, FormRoot, RouterLink],
  template: `
    <div class="container page-head">
      <p class="small"><a routerLink="/admin">← Panel</a></p>
      <h1>Libro de Reclamaciones</h1>
      <p class="lead">Hojas registradas por los clientes. Responde cada una en un plazo no mayor de 15 días hábiles; el cliente ve la respuesta con su enlace y en el PDF.</p>
    </div>
    <div class="container section" style="padding-top: 0">
      @if (complaints.isLoading() && !complaints.hasValue()) {
        <p role="status">Cargando hojas…</p>
      } @else if (complaints.error()) {
        <div class="notice notice--error" role="alert"><p>No se pudieron cargar las hojas.</p></div>
      } @else if (list().length === 0) {
        <p>Aún no hay hojas registradas.</p>
      } @else {
        <div class="layout">
          <div class="table-wrap" tabindex="0" role="region" aria-label="Hojas de reclamación">
            <table>
              <caption class="visually-hidden">Hojas de reclamación, primero las pendientes</caption>
              <thead><tr><th scope="col">Código</th><th scope="col">Tipo</th><th scope="col">Consumidor</th><th scope="col">Fecha</th><th scope="col">Estado</th></tr></thead>
              <tbody>
                @for (item of list(); track item.id) {
                  <tr [class.is-selected]="item.id === selectedId()">
                    <td><button type="button" class="link-btn strong" (click)="select(item)" [attr.aria-pressed]="item.id === selectedId()">{{ item.code }}</button></td>
                    <td>{{ item.type === 'reclamo' ? 'Reclamo' : 'Queja' }}</td>
                    <td>{{ item.name }}</td>
                    <td>{{ item.createdAt | date: 'short' }}</td>
                    <td><span class="tag" [class.tag--ok]="item.status === 'respondida'">{{ item.status === 'respondida' ? 'Respondida' : 'Pendiente' }}</span></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (selected(); as c) {
            <section class="card" aria-labelledby="detail-title">
              <h2 #detailTitle id="detail-title" class="title" tabindex="-1">{{ c.code }} · {{ c.type === 'reclamo' ? 'Reclamo' : 'Queja' }}</h2>
              <dl class="facts small">
                <dt>Consumidor</dt><dd>{{ c.name }} · {{ c.documentType }} {{ c.documentNumber }}</dd>
                <dt>Contacto</dt><dd>{{ c.phone }} · {{ c.email }}</dd>
                <dt>Domicilio</dt><dd>{{ c.address }}</dd>
                @if (c.guardian) { <dt>Apoderado</dt><dd>{{ c.guardian }} (menor de edad)</dd> }
                <dt>{{ c.itemType === 'producto' ? 'Producto' : 'Servicio' }}</dt><dd>{{ c.itemDescription }} · {{ c.amount | currency: 'PEN' : 'symbol-narrow' }}</dd>
                @if (c.orderCode) { <dt>Pedido</dt><dd><a [routerLink]="['/pedidos', c.orderCode]">{{ c.orderCode }}</a></dd> }
                <dt>Detalle</dt><dd class="pre">{{ c.detail }}</dd>
                <dt>Pide</dt><dd class="pre">{{ c.request }}</dd>
              </dl>
              <form [formRoot]="reply" class="stack">
                <div class="field">
                  <label for="response">{{ c.response ? 'Respuesta (puedes corregirla)' : 'Respuesta al consumidor' }}</label>
                  <textarea id="response" class="input" rows="5" [formField]="reply.response"></textarea>
                  @if (reply.response().touched() && reply.response().invalid()) { <p class="field-error">Entre 5 y 3000 caracteres.</p> }
                </div>
                @if (error(); as message) { <div class="notice notice--error" role="alert"><p>{{ message }}</p></div> }
                @if (saved()) { <p class="notice notice--ok" role="status">Respuesta guardada.</p> }
                <button type="submit" class="btn btn--primary btn--block" [disabled]="saving()">{{ saving() ? 'Guardando…' : 'Guardar respuesta' }}</button>
              </form>
            </section>
          } @else {
            <p class="card muted">Elige una hoja para ver el detalle y responderla.</p>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .layout { display: grid; gap: 24px; align-items: start; }
    @media (min-width: 1100px) { .layout { grid-template-columns: 1.1fr 1fr; } }
    .table-wrap { overflow-x: auto; background: var(--surface); border-radius: var(--radius); }
    table { width: 100%; border-collapse: collapse; min-width: 560px; }
    th, td { text-align: left; padding: 12px 16px; border-bottom: 1px solid var(--line); }
    thead th { font-size: 0.8125rem; text-transform: uppercase; letter-spacing: 0.06em; }
    tr.is-selected { background: var(--accent-soft); }
    .strong { font-weight: 700; white-space: nowrap; }
    .title { font-size: 1.25rem; margin: 0; }
    .facts { display: grid; grid-template-columns: 110px 1fr; gap: 6px 12px; margin: 0; }
    .facts dt { font-weight: 700; }
    .facts dd { margin: 0; }
    .pre { white-space: pre-wrap; }
    .stack { display: grid; gap: 14px; }
    .tag--ok { background: #dcfce7; color: #14532d; }
  `,
})
export default class AdminComplaints {
  private readonly api = inject(Api);
  private readonly injector = inject(Injector);
  private readonly detailTitle = viewChild<ElementRef<HTMLElement>>('detailTitle');
  protected readonly complaints = httpResource<{ complaints: Complaint[] }>(() => '/api/admin/complaints');
  protected readonly list = computed(() => this.complaints.hasValue() ? this.complaints.value().complaints : []);
  protected readonly selectedId = signal<number | null>(null);
  protected readonly selected = computed(() => this.list().find(item => item.id === this.selectedId()) ?? null);
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);

  private readonly model = signal({ response: '' });
  protected readonly reply = form(this.model, path => {
    required(path.response);
    minLength(path.response, 5);
    maxLength(path.response, 3000);
  }, { submission: { action: async field => { await this.save(field().value().response); return undefined; } } });

  protected select(item: Complaint) {
    this.selectedId.set(item.id);
    this.model.set({ response: item.response ?? '' });
    this.reply().reset();
    this.saved.set(false);
    this.error.set(null);
    afterNextRender(() => this.detailTitle()?.nativeElement.focus(), { injector: this.injector });
  }

  private async save(response: string) {
    const id = this.selectedId();
    if (id === null) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const updated = await firstValueFrom(this.api.respondComplaint(id, response));
      this.complaints.update(value => value && { complaints: value.complaints.map(item => item.id === id ? updated : item) });
      this.saved.set(true);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
