import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Complaint as ComplaintModel } from '../core/api';

@Component({
  selector: 'app-complaint',
  imports: [DatePipe, RouterLink],
  template: `
    <div class="container page-head narrow">
      <h1>Hoja de reclamación</h1>
    </div>
    <div class="container narrow section" style="padding-top: 0">
      @if (complaint.isLoading()) {
        <p role="status">Cargando…</p>
      } @else if (complaint.error()) {
        <div class="notice notice--error" role="alert"><p>No encontramos esta hoja. Revisa el enlace que guardaste.</p></div>
        <p><a routerLink="/libro-de-reclamaciones">Registrar una nueva hoja</a></p>
      } @else if (complaint.hasValue()) {
        @let c = complaint.value();
        <section class="card" aria-labelledby="sheet-title">
          <h2 id="sheet-title" class="title">{{ c.code }} · {{ c.type === 'reclamo' ? 'Reclamo' : 'Queja' }}</h2>
          <p class="small muted">Registrada el {{ c.createdAt | date: 'long' }}</p>
          <p><span class="tag" [class.tag--ok]="c.status === 'respondida'">{{ c.status === 'respondida' ? 'Respondida' : 'Pendiente de respuesta' }}</span></p>
          <h3 class="subtitle">Tu detalle</h3>
          <p class="pre">{{ c.detail }}</p>
          <h3 class="subtitle">Respuesta del proveedor</h3>
          @if (c.response) {
            <p class="pre">{{ c.response }}</p>
            <p class="small muted">Respondida el {{ c.respondedAt | date: 'long' }}</p>
          } @else {
            <p class="muted">Aún no hay respuesta. El plazo es de hasta 15 días hábiles.</p>
          }
          <a class="btn btn--primary btn--block" [href]="'/api/complaints/' + token() + '/pdf'" download>Descargar hoja (PDF)</a>
        </section>
      }
    </div>
  `,
  styles: `
    .narrow { max-width: 760px; }
    .title { font-size: 1.25rem; margin: 0; }
    .subtitle { font-size: 1rem; margin: 8px 0 0; }
    .pre { white-space: pre-wrap; }
    .tag--ok { background: #dcfce7; color: #14532d; }
  `,
})
export default class Complaint {
  readonly token = input.required<string>();
  protected readonly complaint = httpResource<ComplaintModel>(() => `/api/complaints/${encodeURIComponent(this.token())}`);
}
