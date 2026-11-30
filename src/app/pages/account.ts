import { CurrencyPipe, DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, maxLength, pattern, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { errorMessage, stageNames, type Order } from '../core/api';
import { AuthStore } from '../core/auth-store';

type Profile = { name: string; phone: string; ruc: string; businessName: string };
/** Igual que el servidor: 11 dígitos que empiezan por 10, 15, 17 o 20. */
export const RUC = /^(10|15|17|20)\d{9}$/;

@Component({
  selector: 'app-account',
  imports: [CurrencyPipe, DatePipe, RouterLink, FormField, FormRoot],
  template: `
    <div class="container page-head">
      <h1>Mi cuenta</h1>
      <p class="lead">Hola, {{ auth.user()?.name }}. Aquí editas tus datos y sigues tus pedidos.</p>
    </div>
    <div class="container layout">
      <section class="card" aria-labelledby="profile-title">
        <h2 id="profile-title" class="title">Mis datos</h2>
        <p class="small muted">Correo: {{ auth.user()?.email }}</p>
        <form [formRoot]="profile" class="stack">
          <div class="field">
            <label for="name">Nombre completo</label>
            <input id="name" class="input" autocomplete="name" [formField]="profile.name">
            @if (profile.name().touched() && profile.name().invalid()) { <p class="field-error">Indica tu nombre (hasta 100 caracteres).</p> }
          </div>
          <div class="field">
            <label for="phone">Teléfono <span class="muted">(opcional)</span></label>
            <input id="phone" class="input" type="tel" autocomplete="tel" [formField]="profile.phone">
            @if (profile.phone().touched() && profile.phone().invalid()) { <p class="field-error">Solo dígitos, espacios, guiones y un + inicial.</p> }
          </div>
          <fieldset class="invoice">
            <legend>Datos para factura <span class="muted">(opcional)</span></legend>
            <div class="field">
              <label for="ruc">RUC</label>
              <input id="ruc" class="input" inputmode="numeric" [formField]="profile.ruc">
              @if (profile.ruc().touched() && profile.ruc().invalid()) { <p class="field-error">11 dígitos que empiezan por 10, 15, 17 o 20, junto con la razón social.</p> }
            </div>
            <div class="field">
              <label for="business">Razón social</label>
              <input id="business" class="input" autocomplete="organization" [formField]="profile.businessName">
              @if (profile.businessName().touched() && profile.businessName().invalid()) { <p class="field-error">Indica la razón social si pusiste un RUC.</p> }
            </div>
          </fieldset>
          @if (message(); as text) { <div class="notice" [class.notice--error]="failed()" [class.notice--ok]="!failed()" role="status"><p>{{ text }}</p></div> }
          <button type="submit" class="btn btn--primary btn--block" [disabled]="saving()">{{ saving() ? 'Guardando…' : 'Guardar cambios' }}</button>
        </form>
        <button type="button" class="btn btn--block" (click)="logout()">Cerrar sesión</button>
      </section>

      <section class="card" aria-labelledby="orders-title">
        <h2 id="orders-title" class="title">Mis pedidos</h2>
        @if (orders.isLoading()) {
          <p role="status">Cargando pedidos…</p>
        } @else if (orders.error()) {
          <div class="notice notice--error" role="alert"><p>No se pudieron cargar tus pedidos.</p></div>
        } @else if (orders.hasValue() && orders.value().orders.length) {
          <div class="table-wrap">
            <table>
              <caption class="visually-hidden">Mis pedidos</caption>
              <thead><tr><th scope="col">Pedido</th><th scope="col">Fecha</th><th scope="col">Comprobante</th><th scope="col">Etapa</th><th scope="col" class="num">Total</th></tr></thead>
              <tbody>
                @for (order of orders.value().orders; track order.id) {
                  <tr>
                    <td><a [routerLink]="['/pedidos', order.id]">{{ order.id }}</a></td>
                    <td>{{ order.createdAt | date: 'short' }}</td>
                    <td>{{ order.invoice.type === 'factura' ? 'Factura' : 'Boleta' }}</td>
                    <td>{{ names[order.stage] }}</td>
                    <td class="num">{{ order.total | currency: 'PEN' : 'symbol-narrow' : '1.0-0' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p>Todavía no tienes pedidos. <a routerLink="/equipos">Elige un equipo</a> o <a routerLink="/configurador">arma el tuyo</a>.</p>
        }
      </section>
    </div>
  `,
  styles: `
    .layout { display: grid; gap: 24px; padding-bottom: 64px; align-items: start; }
    @media (min-width: 960px) { .layout { grid-template-columns: 420px minmax(0, 1fr); } }
    .title { font-size: 1.25rem; margin: 0; }
    .stack { display: grid; gap: 16px; }
    .invoice { border: 1px solid var(--line-strong); border-radius: var(--radius-sm); padding: 12px 16px 16px; margin: 0; display: grid; gap: 12px; }
    .invoice legend { font-weight: 700; font-size: 0.875rem; padding: 0 6px; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; min-width: 480px; background: var(--bg); border: 1px solid var(--line); }
    th, td { text-align: left; padding: 10px 12px; border: 1px solid var(--line); }
    thead th { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.06em; }
    td a { font-weight: 700; }
    .num { text-align: right; }
  `,
})
export default class Account {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  protected readonly orders = httpResource<{ orders: Order[] }>(() => '/api/account/orders');
  protected readonly names = stageNames;
  protected readonly saving = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly failed = signal(false);

  private readonly user = this.auth.user();
  protected readonly profile = form(
    signal<Profile>({ name: this.user?.name ?? '', phone: this.user?.phone ?? '', ruc: this.user?.ruc ?? '', businessName: this.user?.businessName ?? '' }),
    path => {
      required(path.name);
      maxLength(path.name, 100);
      pattern(path.phone, /^(\+?[\d\s-]{6,20})?$/);
      pattern(path.ruc, /^((10|15|17|20)\d{9})?$/);
      required(path.businessName, { when: ({ valueOf }) => valueOf(path.ruc) !== '' });
      required(path.ruc, { when: ({ valueOf }) => valueOf(path.businessName) !== '' });
      maxLength(path.businessName, 150);
    },
    { submission: { action: async field => { await this.save(field().value()); return undefined; } } },
  );

  private async save(value: Profile) {
    this.saving.set(true);
    this.message.set(null);
    try {
      await this.auth.updateProfile(value);
      this.failed.set(false);
      this.message.set('Datos guardados.');
    } catch (error) {
      this.failed.set(true);
      this.message.set(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async logout() {
    await this.auth.logout();
    await this.router.navigateByUrl('/');
  }
}
