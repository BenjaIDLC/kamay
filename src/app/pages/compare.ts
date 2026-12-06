import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Part } from '../core/api';
import { CatalogStore } from '../core/catalog-store';
import { CompareStore, MAX_COMPARE } from '../core/compare-store';
import { ConfiguratorStore } from '../core/configurator-store';
import { BENCHMARK_DATE, benchmarks, benchmarkSource, MIN_SUBMISSIONS } from '../shared/benchmarks';
import { formatSpec, specLabels, type SpecKey } from '../shared/spec-labels';

@Component({
  selector: 'app-compare',
  imports: [CurrencyPipe, DecimalPipe, RouterLink],
  template: `
    <div class="container page-head">
      <h1>Comparar componentes</h1>
      <p class="lead">Hasta {{ max }} componentes de la misma categoría, lado a lado. Las diferencias se marcan en cada fila.</p>
    </div>
    <div class="container section" style="padding-top: 0">
      @if (catalog.resource.isLoading()) {
        <p role="status">Cargando catálogo…</p>
      } @else if (parts().length < 2) {
        <div class="notice">
          <p>Elige al menos 2 componentes de la misma categoría con el botón «Comparar» en la página de componentes.</p>
          <a routerLink="/componentes" class="btn btn--small">Ir a componentes</a>
        </div>
      } @else {
        @if (mixed()) { <div class="notice notice--warn" role="status"><p>Solo se comparan componentes de una misma categoría: se muestran los de {{ catalog.categoryName(parts()[0].category) }}.</p></div> }
        @if (showBenchmark()) {
          <div class="notice small bench-note">
            <p><strong>Rendimiento en Blender:</strong> puntaje mediano de Blender Benchmark (más alto es mejor), tomado de resultados públicos de Blender Open Data el {{ benchmarkDate }}. Mide render en Blender, no FPS en juegos, y varía según la versión y el sistema. Solo se muestra con al menos {{ minSubmissions }} resultados.</p>
          </div>
        }
        <div class="table-wrap">
          <table [style.--cols]="parts().length">
            <caption class="visually-hidden">Comparación de {{ catalog.categoryName(parts()[0].category) }}</caption>
            <thead>
              <tr>
                <td></td>
                @for (part of parts(); track part.id) {
                  <th scope="col">
                    <span class="brand">{{ part.brand }}</span>
                    <span class="name">{{ part.name }}</span>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              <tr [class.differs]="differs(priceValues())">
                <th scope="row">Precio</th>
                @for (part of parts(); track part.id) {
                  <td class="price">{{ part.price | currency: 'PEN' : 'symbol-narrow' : '1.0-0' }}@if (part.price === cheapest()) { <span class="badge">Más económico</span> }</td>
                }
              </tr>
              @if (showBenchmark()) {
                <tr class="differs">
                  <th scope="row">Rendimiento en Blender</th>
                  @for (part of parts(); track part.id) {
                    <td>
                      @if (bench(part.id); as b) {
                        @if (b.score !== null) {
                          <span class="score">{{ b.score | number: '1.0-0' }}</span>
                          @if (b.score === bestScore()) { <span class="badge">Más rápido</span> }
                          <span class="meter" aria-hidden="true"><span [style.width.%]="(b.score / bestScore()) * 100"></span></span>
                          <span class="small muted block">{{ b.score / part.price * 1000 | number: '1.0-0' }} puntos por cada S/ 1000 · {{ b.submissions | number }} resultados</span>
                        } @else {
                          <span class="small muted block">Sin datos suficientes ({{ b.submissions }} {{ b.submissions === 1 ? 'resultado' : 'resultados' }}).</span>
                        }
                        <a class="small" [href]="source(part.id)" target="_blank" rel="noopener">Fuente<span class="visually-hidden">: Blender Open Data, {{ b.device }} (se abre en otra pestaña)</span></a>
                      } @else {
                        <span class="small muted block">Sin datos.</span>
                      }
                    </td>
                  }
                </tr>
              }
              @for (row of rows(); track row.label) {
                <tr [class.differs]="differs(row.values)">
                  <th scope="row">{{ row.label }}</th>
                  @for (value of row.values; track $index) { <td>{{ value }}</td> }
                </tr>
              }
              <tr [class.differs]="differs(useValues())">
                <th scope="row">Recomendado para</th>
                @for (value of useValues(); track $index) { <td>{{ value }}</td> }
              </tr>
              <tr>
                <th scope="row">Por qué está en el catálogo</th>
                @for (part of parts(); track part.id) { <td class="small">{{ part.rationale }}</td> }
              </tr>
              <tr>
                <th scope="row"><span class="visually-hidden">Acciones</span></th>
                @for (part of parts(); track part.id) {
                  <td>
                    <div class="col-actions">
                      @if (inBuild(part)) {
                        <a routerLink="/configurador" class="btn btn--small btn--block">En tu equipo · Ver</a>
                      } @else {
                        <button type="button" class="btn btn--primary btn--small btn--block" (click)="add(part)">Añadir a mi equipo<span class="visually-hidden"> {{ part.name }}</span></button>
                      }
                      <button type="button" class="btn btn--small btn--block" (click)="remove(part)">Quitar<span class="visually-hidden"> {{ part.name }}</span> de la comparación</button>
                    </div>
                  </td>
                }
              </tr>
            </tbody>
          </table>
        </div>
        <p class="small muted legend"><span class="swatch" aria-hidden="true"></span> Fila resaltada: los valores son distintos.</p>
        <p class="visually-hidden" aria-live="polite">{{ announcement() }}</p>
      }
    </div>
  `,
  styles: `
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; min-width: calc(200px + var(--cols) * 220px); table-layout: fixed; border: 1px solid var(--line); }
    th, td { text-align: left; padding: 12px 14px; border: 1px solid var(--line); vertical-align: top; }
    thead th { background: var(--surface); }
    thead td { border-top-color: transparent; border-left-color: transparent; }
    tbody th { width: 200px; font-size: 0.875rem; color: var(--muted); font-weight: 600; }
    @media (max-width: 600px) {
      table { min-width: calc(110px + var(--cols) * 170px); }
      tbody th { width: 110px; }
      th, td { padding: 10px; }
    }
    .brand { display: block; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
    .name { display: block; font-size: 1.05rem; font-weight: 800; }
    .price { font-weight: 800; font-size: 1.1rem; }
    .badge { display: inline-block; margin-left: 8px; font-size: 0.7rem; font-weight: 700; padding: 3px 8px; border-radius: 999px; background: var(--accent-soft); color: #5b21b6; vertical-align: middle; }
    tr.differs td, tr.differs th { background: #faf7ff; }
    .col-actions { display: grid; gap: 8px; }
    .bench-note { margin-bottom: 16px; }
    .score { font-weight: 900; font-size: 1.25rem; }
    .block { display: block; }
    .meter { display: block; height: 8px; margin: 8px 0; border-radius: 999px; background: var(--accent-soft); overflow: hidden; }
    .meter span { display: block; height: 100%; background: var(--accent); border-radius: 999px; }
    .legend { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
    .swatch { width: 16px; height: 16px; border-radius: 4px; background: #faf7ff; border: 1px solid var(--line-strong); }
  `,
})
export default class Compare {
  /** `?ids=a,b,c` en la URL: la comparación se puede compartir o recargar. */
  readonly ids = input<string>();
  protected readonly catalog = inject(CatalogStore);
  private readonly compare = inject(CompareStore);
  private readonly configurator = inject(ConfiguratorStore);
  private readonly router = inject(Router);
  protected readonly max = MAX_COMPARE;
  protected readonly announcement = signal('');

  private readonly requested = computed(() => (this.ids() ?? '').split(',').map(id => id.trim()).filter(Boolean).slice(0, MAX_COMPARE));
  private readonly found = computed(() => this.requested().map(id => this.catalog.part(id)).filter((part): part is Part => !!part));
  protected readonly parts = computed(() => this.found().filter(part => part.category === this.found()[0]?.category));
  protected readonly mixed = computed(() => this.parts().length < this.found().length);

  protected readonly rows = computed(() => {
    const keys = Object.keys(specLabels).filter(key => this.parts().some(part => part.specs[key] !== undefined)) as SpecKey[];
    const rows = keys.map(key => ({ label: specLabels[key] as string, values: this.parts().map(part => formatSpec(part.specs[key])) }));
    if (this.parts().some(part => part.specs['integratedGraphics'] !== undefined)) {
      rows.push({ label: 'Gráficos integrados', values: this.parts().map(part => formatSpec(part.specs['integratedGraphics'])) });
    }
    return rows;
  });
  protected readonly benchmarkDate = BENCHMARK_DATE;
  protected readonly minSubmissions = MIN_SUBMISSIONS;
  protected readonly showBenchmark = computed(() => ['cpu', 'gpu'].includes(this.parts()[0]?.category ?? ''));
  protected readonly bestScore = computed(() => Math.max(1, ...this.parts().map(part => benchmarks[part.id]?.score ?? 0)));
  protected bench(id: string) {
    return benchmarks[id] ?? null;
  }
  protected source(id: string) {
    return benchmarkSource(benchmarks[id]!);
  }
  protected readonly priceValues = computed(() => this.parts().map(part => String(part.price)));
  protected readonly cheapest = computed(() => Math.min(...this.parts().map(part => part.price)));
  protected readonly useValues = computed(() => this.parts().map(part =>
    part.uses.map(id => this.catalog.profile(id)?.name).filter(Boolean).join(', ') || '—'));

  constructor() {
    // La selección de la página de componentes sigue a la URL.
    effect(() => { if (this.parts().length) this.compare.ids.set(this.parts().map(part => part.id)); });
  }

  protected differs(values: string[]) {
    return new Set(values).size > 1;
  }

  protected inBuild(part: Part) {
    return this.configurator.componentIds().includes(part.id);
  }

  protected add(part: Part) {
    this.configurator.choose(part);
    this.announcement.set(`${part.name} añadido a tu equipo.`);
  }

  protected remove(part: Part) {
    const ids = this.parts().filter(item => item.id !== part.id).map(item => item.id);
    this.compare.ids.set(ids);
    void this.router.navigate([], { queryParams: { ids: ids.join(',') || null }, replaceUrl: true });
  }
}
