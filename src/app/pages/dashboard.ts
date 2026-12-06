import { CurrencyPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { stageNames, type Complaint, type Dashboard as DashboardData } from '../core/api';
import { CatalogStore } from '../core/catalog-store';

type Bar = { label: string; value: number; text: string };

/** Lista de barras horizontales: la barra es decorativa y el valor va en texto, así se lee igual con lector de pantalla. */
@Component({
  selector: 'app-bars',
  template: `
    @if (bars().length) {
      <ul class="bars">
        @for (bar of bars(); track bar.label) {
          <li>
            <span class="bars__label">{{ bar.label }}</span>
            <span class="bars__value">{{ bar.text }}</span>
            <span class="bars__track" aria-hidden="true"><span class="bars__fill" [style.width.%]="percent(bar.value)"></span></span>
          </li>
        }
      </ul>
    } @else {
      <p class="muted">Sin datos todavía.</p>
    }
  `,
  styles: `
    .bars { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
    li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: center; }
    .bars__label { font-weight: 600; font-size: 0.9rem; overflow-wrap: anywhere; }
    .bars__value { font-weight: 700; font-size: 0.9rem; text-align: right; }
    .bars__track { grid-column: 1 / -1; height: 10px; background: var(--bg); border-radius: 999px; overflow: hidden; }
    .bars__fill { display: block; height: 100%; background: var(--accent); border-radius: 999px; min-width: 2px; }
  `,
})
export class Bars {
  readonly bars = input.required<Bar[]>();
  private readonly max = computed(() => Math.max(1, ...this.bars().map(bar => bar.value)));
  protected percent(value: number) {
    return (value / this.max()) * 100;
  }
}

const soles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', maximumFractionDigits: 0 });
const monthName = new Intl.DateTimeFormat('es-PE', { month: 'short', year: 'numeric', timeZone: 'UTC' });

@Component({
  selector: 'app-dashboard',
  imports: [Bars, CurrencyPipe, RouterLink],
  template: `
    <div class="container page-head">
      <h1>Panel de administración</h1>
      <p class="lead">Resumen de ventas y accesos a la gestión de pedidos, catálogo y reclamaciones. Los montos incluyen IGV.</p>
    </div>
    <div class="container section" style="padding-top: 0">
      <nav class="shortcuts" aria-label="Gestión">
        <a class="btn btn--block" routerLink="/pedidos">Pedidos</a>
        <a class="btn btn--block" routerLink="/admin/catalogo">Catálogo</a>
        <a class="btn btn--block" routerLink="/admin/reclamos">Reclamaciones @if (pending()) { <span class="badge">{{ pending() }} {{ pending() === 1 ? 'pendiente' : 'pendientes' }}</span> }</a>
        <a class="btn btn--primary btn--block" href="/api/reports/orders.xlsx" download>Exportar a Excel</a>
      </nav>

      @if (data.isLoading() && !data.hasValue()) {
        <p role="status">Cargando indicadores…</p>
      } @else if (data.error()) {
        <div class="notice notice--error" role="alert"><p>No se pudieron cargar los indicadores.</p></div>
      } @else if (data.hasValue()) {
        @let d = data.value();
        <ul class="kpis">
          <li class="card"><span class="kpi__label">Ingresos</span><span class="kpi__value">{{ d.revenue | currency: 'PEN' : 'symbol-narrow' : '1.0-0' }}</span></li>
          <li class="card"><span class="kpi__label">Pedidos</span><span class="kpi__value">{{ d.orders }}</span></li>
          <li class="card"><span class="kpi__label">Ticket promedio</span><span class="kpi__value">{{ d.averageTicket | currency: 'PEN' : 'symbol-narrow' : '1.0-0' }}</span></li>
          <li class="card"><span class="kpi__label">Por entregar</span><span class="kpi__value">{{ d.inProgress }}</span></li>
        </ul>

        <div class="charts">
          <section class="card" aria-labelledby="months-title">
            <h2 id="months-title" class="title">Ventas de los últimos 6 meses</h2>
            <app-bars [bars]="months()" />
          </section>
          <section class="card" aria-labelledby="stages-title">
            <h2 id="stages-title" class="title">Pedidos por etapa</h2>
            <app-bars [bars]="stages()" />
          </section>
          <section class="card" aria-labelledby="categories-title">
            <h2 id="categories-title" class="title">Ingresos por categoría</h2>
            <app-bars [bars]="categories()" />
          </section>
          <section class="card" aria-labelledby="profiles-title">
            <h2 id="profiles-title" class="title">Ventas por uso</h2>
            <app-bars [bars]="profiles()" />
          </section>
        </div>

        <section class="card top" aria-labelledby="top-title">
          <h2 id="top-title" class="title">Componentes más vendidos</h2>
          @if (d.topProducts.length) {
            <div class="table-wrap" tabindex="0" role="region" aria-label="Tabla de componentes más vendidos">
              <table>
                <thead><tr><th scope="col">Componente</th><th scope="col" class="num">Unidades</th><th scope="col" class="num">Ingresos</th></tr></thead>
                <tbody>
                  @for (product of d.topProducts; track product.id) {
                    <tr><td>{{ product.name }}</td><td class="num">{{ product.units }}</td><td class="num">{{ product.revenue | currency: 'PEN' : 'symbol-narrow' : '1.0-0' }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="muted">Sin ventas todavía.</p>
          }
        </section>
      }
    </div>
  `,
  styles: `
    .shortcuts { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); margin-bottom: 24px; }
    .badge { white-space: nowrap; margin-left: 8px; background: var(--block); color: #fff; border-radius: 999px; padding: 2px 10px; font-size: 0.75rem; }
    .kpis { list-style: none; margin: 0 0 24px; padding: 0; display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
    .kpi__label { font-size: 0.8125rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
    .kpi__value { font-size: clamp(1.5rem, 3vw, 2rem); font-weight: 900; }
    .charts { display: grid; gap: 24px; margin-bottom: 24px; }
    @media (min-width: 900px) { .charts { grid-template-columns: 1fr 1fr; } }
    .title { font-size: 1.125rem; margin: 0 0 8px; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line-strong); }
    thead th { font-size: 0.8125rem; text-transform: uppercase; letter-spacing: 0.06em; }
    .num { text-align: right; }
  `,
})
export default class Dashboard {
  private readonly catalog = inject(CatalogStore);
  protected readonly data = httpResource<DashboardData>(() => '/api/admin/dashboard');
  private readonly complaints = httpResource<{ complaints: Complaint[] }>(() => '/api/admin/complaints');
  protected readonly pending = computed(() =>
    this.complaints.hasValue() ? this.complaints.value().complaints.filter(item => item.status === 'pendiente').length : 0);

  protected readonly months = computed<Bar[]>(() => (this.data.value()?.months ?? []).map(month => ({
    label: monthName.format(new Date(`${month.month}-15T12:00:00Z`)), value: month.revenue,
    text: `${soles.format(month.revenue)} · ${month.orders} ${month.orders === 1 ? 'pedido' : 'pedidos'}`,
  })));
  protected readonly stages = computed<Bar[]>(() => (this.data.value()?.stages ?? []).map(item => ({
    label: stageNames[item.stage], value: item.orders, text: String(item.orders),
  })));
  protected readonly categories = computed<Bar[]>(() => (this.data.value()?.categories ?? []).map(item => ({
    label: this.catalog.categoryName(item.category), value: item.revenue, text: soles.format(item.revenue),
  })));
  protected readonly profiles = computed<Bar[]>(() => (this.data.value()?.profiles ?? []).map(item => ({
    label: this.catalog.profile(item.profileId)?.name ?? 'Sin uso indicado', value: item.revenue,
    text: `${soles.format(item.revenue)} · ${item.orders}`,
  })));
}
