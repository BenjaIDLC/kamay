import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { email, form, FormField, FormRoot, maxLength, pattern, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api, errorMessage } from '../core/api';
import { AuthStore } from '../core/auth-store';
import { RUC } from './account';
import { CatalogStore } from '../core/catalog-store';
import { ConfiguratorStore } from '../core/configurator-store';
import { ChecksList } from '../shared/checks-list';

type Customer = { name: string; email: string; invoice: 'boleta' | 'factura'; ruc: string; businessName: string };

@Component({
  selector: 'app-checkout',
  imports: [CurrencyPipe, RouterLink, FormField, FormRoot, ChecksList],
  template: `
    <div class="container page-head">
      <h1>Finalizar pedido</h1>
      <p class="lead">Revisa tu equipo y confirma el pago simulado. El servidor vuelve a validar la configuración antes de crear el pedido.</p>
    </div>
    <div class="container layout">
      @if (!store.validation()) {
        <p role="status">Validando tu configuración…</p>
      } @else if (!store.upToDate() || store.validation()!.status !== 'valida') {
        <div class="notice notice--warn">
          <p>Tu equipo todavía no se puede pedir: debe estar completo y ser compatible.</p>
          <a routerLink="/configurador" class="btn btn--small">Volver al configurador</a>
        </div>
      } @else {
        @let v = store.validation()!;
        <section class="card" aria-labelledby="summary-title">
          <h2 id="summary-title" class="title">Tu equipo</h2>
          @if (store.origin(); as origin) { <p class="small muted">Basado en {{ origin }}</p> }
          <table class="items">
            <caption class="visually-hidden">Componentes y precios</caption>
            <tbody>
              @for (part of v.parts; track part.id) {
                <tr>
                  <th scope="row">{{ catalog.categoryName(part.category) }}</th>
                  <td>{{ part.brand }} {{ part.name }}</td>
                  <td class="num">{{ part.price | currency: 'PEN' : 'symbol-narrow' : '1.0-0' }}</td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr><th scope="row" colspan="2">Total <span class="small muted">(IGV incluido)</span></th><td class="num total">{{ v.total | currency: 'PEN' : 'symbol-narrow' : '1.0-0' }}</td></tr>
            </tfoot>
          </table>
          <details>
            <summary>Ver comprobaciones de compatibilidad</summary>
            <app-checks-list [checks]="v.checks" />
          </details>
          <a routerLink="/configurador" class="small">Modificar equipo</a>
        </section>

        <section class="card" aria-labelledby="pay-title">
          <h2 id="pay-title" class="title">Datos y pago</h2>
          @if (!auth.user()) {
            <p class="small">¿Tienes cuenta? <a routerLink="/ingresar" [queryParams]="{ volver: '/pedido' }">Ingresa</a> para completar tus datos y ver el pedido en «Mis pedidos». También puedes seguir como invitado.</p>
          }
          <form [formRoot]="customer" class="pay">
            <div class="field">
              <label for="name">Nombre completo</label>
              <input id="name" class="input" autocomplete="name" [formField]="customer.name">
              @if (customer.name().touched() && customer.name().invalid()) {
                <p class="field-error">Indica tu nombre.</p>
              }
            </div>
            <div class="field">
              <label for="email">Correo electrónico</label>
              <input id="email" class="input" type="email" autocomplete="email" [formField]="customer.email">
              @if (customer.email().touched() && customer.email().invalid()) {
                <p class="field-error">Indica un correo válido.</p>
              }
            </div>
            <fieldset class="invoice">
              <legend>Comprobante</legend>
              <div class="options">
                <label class="check"><input type="radio" value="boleta" [formField]="customer.invoice"> Boleta</label>
                <label class="check"><input type="radio" value="factura" [formField]="customer.invoice"> Factura</label>
              </div>
              @if (customer.invoice().value() === 'factura') {
                <div class="field">
                  <label for="ruc">RUC</label>
                  <input id="ruc" class="input" inputmode="numeric" [formField]="customer.ruc">
                  @if (customer.ruc().touched() && customer.ruc().invalid()) { <p class="field-error">11 dígitos que empiezan por 10, 15, 17 o 20.</p> }
                </div>
                <div class="field">
                  <label for="business">Razón social</label>
                  <input id="business" class="input" autocomplete="organization" [formField]="customer.businessName">
                  @if (customer.businessName().touched() && customer.businessName().invalid()) { <p class="field-error">Indica la razón social (hasta 150 caracteres).</p> }
                </div>
              }
              <p class="small muted">El comprobante es simulado: no se emite ante SUNAT.</p>
            </fieldset>
            <div class="notice small">
              <p><strong>Pago simulado.</strong> Este prototipo no cobra dinero ni solicita datos de tarjeta. Al confirmar se crea el pedido y podrás seguir sus etapas.</p>
            </div>
            @if (error(); as message) { <div class="notice notice--error" role="alert"><p>{{ message }}</p></div> }
            <button type="submit" class="btn btn--primary" [disabled]="submitting()">
              {{ submitting() ? 'Creando pedido…' : 'Confirmar pago simulado · ' + (v.total | currency: 'PEN' : 'symbol-narrow' : '1.0-0') }}
            </button>
          </form>
        </section>
      }
    </div>
  `,
  styles: `
    .layout { display: grid; gap: 24px; padding-bottom: 64px; align-items: start; }
    @media (min-width: 960px) { .layout { grid-template-columns: minmax(0, 1fr) 400px; } }
    .title { font-size: 1.25rem; margin: 0; }
    .items { width: 100%; border-collapse: collapse; font-size: 0.925rem; }
    .items th, .items td { text-align: left; padding: 8px 8px 8px 0; border-top: 1px solid var(--line); vertical-align: top; }
    .items tbody th { color: var(--muted); font-weight: 500; white-space: nowrap; }
    .num { text-align: right !important; white-space: nowrap; font-weight: 700; }
    .total { font-size: 1.25rem; font-weight: 900; }
    details summary { cursor: pointer; font-weight: 700; padding: 8px 0; }
    .pay { display: grid; gap: 16px; }
    .invoice { border: 1px solid var(--line-strong); border-radius: var(--radius-sm); padding: 12px 16px 16px; margin: 0; display: grid; gap: 12px; }
    .invoice legend { font-weight: 700; font-size: 0.875rem; padding: 0 6px; }
    .options { display: flex; gap: 24px; }
    .invoice p { margin: 0; }
  `,
})
export default class Checkout {
  protected readonly store = inject(ConfiguratorStore);
  protected readonly catalog = inject(CatalogStore);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly auth = inject(AuthStore);
  private readonly model = signal<Customer>({ name: '', email: '', invoice: 'boleta', ruc: '', businessName: '' });

  protected readonly customer = form(
    this.model,
    path => {
      required(path.name);
      maxLength(path.name, 100);
      required(path.email);
      email(path.email);
      const isInvoice = ({ valueOf }: { valueOf: (p: typeof path.invoice) => string }) => valueOf(path.invoice) === 'factura';
      required(path.ruc, { when: isInvoice });
      pattern(path.ruc, RUC, { when: isInvoice });
      required(path.businessName, { when: isInvoice });
      maxLength(path.businessName, 150);
    },
    { submission: { action: async field => { await this.placeOrder(field().value()); return undefined; } } },
  );

  constructor() {
    // Con sesión, el checkout se completa con los datos del perfil (RF-30); si tiene RUC, propone factura.
    void this.auth.ready.then(() => {
      const user = this.auth.user();
      if (!user) return;
      this.model.update(value => ({
        name: value.name || user.name, email: value.email || user.email,
        invoice: user.ruc ? 'factura' : value.invoice, ruc: value.ruc || (user.ruc ?? ''), businessName: value.businessName || (user.businessName ?? ''),
      }));
    });
  }

  private async placeOrder({ name, email, invoice, ruc, businessName }: Customer) {
    this.submitting.set(true);
    this.error.set(null);
    try {
      const order = await firstValueFrom(this.api.createOrder({ ...this.store.input(), customer: { name, email },
        invoice: invoice === 'factura' ? { type: 'factura', ruc, businessName } : { type: 'boleta', ruc: null, businessName: null } }));
      this.store.reset();
      await this.router.navigate(['/pedidos', order.id], { queryParams: { nuevo: 1 } });
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.submitting.set(false);
    }
  }
}
