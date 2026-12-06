import { httpResource } from '@angular/common/http';
import { afterNextRender, Component, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { email, form, FormField, FormRoot, max, maxLength, min, minLength, pattern, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api, errorMessage, type ComplaintInput } from '../core/api';

type Draft = ComplaintInput & { truthful: boolean };

@Component({
  selector: 'app-complaint-book',
  imports: [FormField, FormRoot, RouterLink],
  template: `
    <div class="container page-head narrow">
      <h1>Libro de Reclamaciones</h1>
      <p class="lead">Registra un reclamo o una queja. Te daremos un código y una hoja en PDF; el proveedor responde en un plazo no mayor de 15 días hábiles.</p>
      @if (supplier.hasValue()) {
        <p class="small muted">Proveedor: {{ supplier.value().name }} · RUC: {{ supplier.value().ruc }} · {{ supplier.value().address }}</p>
      }
    </div>
    <div class="container narrow section" style="padding-top: 0">
      @if (registered(); as sheet) {
        <section class="card stack" aria-labelledby="done-title">
          <h2 #doneTitle id="done-title" class="title" tabindex="-1">Hoja registrada: {{ sheet.code }}</h2>
          <p>Guarda el enlace de consulta: es la única forma de ver la respuesta del proveedor y no te lo volveremos a mostrar.</p>
          <a class="btn btn--primary btn--block" [href]="'/api/complaints/' + sheet.token + '/pdf'" download>Descargar hoja (PDF)</a>
          <a class="btn btn--block" [routerLink]="['/libro-de-reclamaciones', sheet.token]">Ver estado y respuesta</a>
        </section>
      } @else {
        <form [formRoot]="sheet" class="card stack" novalidate>
          <fieldset class="group">
            <legend>1. Tipo de solicitud</legend>
            <div class="options">
              <label class="check"><input type="radio" value="reclamo" [formField]="sheet.type"> Reclamo: no estoy conforme con el producto o servicio</label>
              <label class="check"><input type="radio" value="queja" [formField]="sheet.type"> Queja: no estoy conforme con la atención recibida</label>
            </div>
          </fieldset>

          <fieldset class="group">
            <legend>2. Tus datos</legend>
            <div class="field">
              <label for="name">Nombre completo</label>
              <input id="name" class="input" autocomplete="name" [formField]="sheet.name">
              @if (sheet.name().touched() && sheet.name().invalid()) { <p class="field-error">Indica tu nombre.</p> }
            </div>
            <div class="pair">
              <div class="field">
                <label for="doc-type">Documento</label>
                <select id="doc-type" class="input" [formField]="sheet.documentType">
                  <option value="DNI">DNI</option><option value="CE">Carné de extranjería</option><option value="Pasaporte">Pasaporte</option>
                </select>
              </div>
              <div class="field">
                <label for="doc-number">Número</label>
                <input id="doc-number" class="input" [attr.inputmode]="sheet.documentType().value() === 'DNI' ? 'numeric' : null" [formField]="sheet.documentNumber">
                @if (sheet.documentNumber().touched() && sheet.documentNumber().invalid()) {
                  <p class="field-error">{{ sheet.documentType().value() === 'DNI' ? 'El DNI tiene 8 dígitos.' : 'Entre 6 y 15 letras o números.' }}</p>
                }
              </div>
            </div>
            <div class="pair">
              <div class="field">
                <label for="phone">Teléfono</label>
                <input id="phone" class="input" type="tel" autocomplete="tel" [formField]="sheet.phone">
                @if (sheet.phone().touched() && sheet.phone().invalid()) { <p class="field-error">Indica un teléfono.</p> }
              </div>
              <div class="field">
                <label for="email">Correo electrónico</label>
                <input id="email" class="input" type="email" autocomplete="email" [formField]="sheet.email">
                @if (sheet.email().touched() && sheet.email().invalid()) { <p class="field-error">Indica un correo válido.</p> }
              </div>
            </div>
            <div class="field">
              <label for="address">Domicilio</label>
              <input id="address" class="input" autocomplete="street-address" [formField]="sheet.address">
              @if (sheet.address().touched() && sheet.address().invalid()) { <p class="field-error">Indica tu domicilio.</p> }
            </div>
            <label class="check"><input type="checkbox" [formField]="sheet.minor"> Soy menor de edad</label>
            @if (sheet.minor().value()) {
              <div class="field">
                <label for="guardian">Nombre del padre, madre o apoderado</label>
                <input id="guardian" class="input" [formField]="sheet.guardian">
                @if (sheet.guardian().touched() && sheet.guardian().invalid()) { <p class="field-error">Indica el nombre de tu padre, madre o apoderado.</p> }
              </div>
            }
          </fieldset>

          <fieldset class="group">
            <legend>3. Producto o servicio</legend>
            <div class="options">
              <label class="check"><input type="radio" value="producto" [formField]="sheet.itemType"> Producto</label>
              <label class="check"><input type="radio" value="servicio" [formField]="sheet.itemType"> Servicio</label>
            </div>
            <div class="field">
              <label for="item">Descripción</label>
              <input id="item" class="input" aria-describedby="item-hint" [formField]="sheet.itemDescription">
              <p id="item-hint" class="small muted">Ej.: equipo Kamay Gaming, tarjeta gráfica, entrega a domicilio.</p>
              @if (sheet.itemDescription().touched() && sheet.itemDescription().invalid()) { <p class="field-error">Describe el producto o servicio.</p> }
            </div>
            <div class="pair">
              <div class="field">
                <label for="amount">Monto reclamado (S/)</label>
                <input id="amount" class="input" type="number" step="0.01" [formField]="sheet.amount">
                @if (sheet.amount().touched() && sheet.amount().invalid()) { <p class="field-error">Indica un monto de 0 o más.</p> }
              </div>
              <div class="field">
                <label for="order">Código de pedido (opcional)</label>
                <input id="order" class="input" [formField]="sheet.orderCode">
                @if (sheet.orderCode().touched() && sheet.orderCode().invalid()) { <p class="field-error">Hasta 16 caracteres.</p> }
              </div>
            </div>
          </fieldset>

          <fieldset class="group">
            <legend>4. Detalle</legend>
            <div class="field">
              <label for="detail">¿Qué pasó?</label>
              <textarea id="detail" class="input" rows="5" aria-describedby="detail-hint" [formField]="sheet.detail"></textarea>
              <p id="detail-hint" class="small muted">Entre 20 y 3000 caracteres.</p>
              @if (sheet.detail().touched() && sheet.detail().invalid()) { <p class="field-error">Cuéntanos lo ocurrido en al menos 20 caracteres.</p> }
            </div>
            <div class="field">
              <label for="request">¿Qué solución pides?</label>
              <textarea id="request" class="input" rows="3" [formField]="sheet.request"></textarea>
              @if (sheet.request().touched() && sheet.request().invalid()) { <p class="field-error">Indica qué solución esperas.</p> }
            </div>
          </fieldset>

          <label class="check"><input type="checkbox" [formField]="sheet.truthful"> Declaro que la información es verdadera.</label>
          @if (sheet.truthful().touched() && sheet.truthful().invalid()) { <p class="field-error">Debes confirmar que la información es verdadera.</p> }
          @if (error(); as message) { <div class="notice notice--error" role="alert"><p>{{ message }}</p></div> }
          <button type="submit" class="btn btn--primary btn--block" [disabled]="submitting()">{{ submitting() ? 'Registrando…' : 'Registrar hoja de reclamación' }}</button>
          <p class="small muted">Registrar un reclamo no impide acudir a otras vías ni es requisito para denunciar ante el INDECOPI. Kamay es un prototipo académico: las hojas se guardan para la demostración.</p>
        </form>
      }
    </div>
  `,
  styles: `
    .narrow { max-width: 760px; }
    .stack { display: grid; gap: 18px; }
    .title { font-size: 1.25rem; margin: 0; }
    .group { border: 1px solid var(--line-strong); border-radius: var(--radius-sm); padding: 12px 16px 16px; margin: 0; display: grid; gap: 14px; }
    .group legend { font-weight: 700; padding: 0 6px; }
    .options { display: grid; gap: 8px; }
    .pair { display: grid; gap: 14px; }
    @media (min-width: 640px) { .pair { grid-template-columns: 1fr 1fr; } }
  `,
})
export default class ComplaintBook {
  private readonly api = inject(Api);
  private readonly injector = inject(Injector);
  private readonly doneTitle = viewChild<ElementRef<HTMLElement>>('doneTitle');
  protected readonly supplier = httpResource<{ name: string; ruc: string; address: string }>(() => '/api/complaints/supplier');
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly registered = signal<{ code: string; token: string } | null>(null);

  protected readonly sheet = form(
    signal<Draft>({
      type: 'reclamo', name: '', documentType: 'DNI', documentNumber: '', phone: '', email: '', address: '', minor: false,
      guardian: '', itemType: 'producto', itemDescription: '', amount: 0, orderCode: '', detail: '', request: '', truthful: false,
    }),
    path => {
      required(path.name);
      maxLength(path.name, 100);
      required(path.documentNumber);
      pattern(path.documentNumber, /^\d{8}$/, { when: ({ valueOf }) => valueOf(path.documentType) === 'DNI' });
      pattern(path.documentNumber, /^[A-Za-z0-9]{6,15}$/, { when: ({ valueOf }) => valueOf(path.documentType) !== 'DNI' });
      required(path.phone);
      minLength(path.phone, 7);
      maxLength(path.phone, 20);
      required(path.email);
      email(path.email);
      required(path.address);
      minLength(path.address, 4);
      required(path.guardian, { when: ({ valueOf }) => valueOf(path.minor) });
      required(path.itemDescription);
      minLength(path.itemDescription, 3);
      min(path.amount, 0);
      max(path.amount, 1_000_000);
      maxLength(path.orderCode, 16);
      minLength(path.detail, 20);
      maxLength(path.detail, 3000);
      required(path.detail);
      required(path.request);
      minLength(path.request, 5);
      required(path.truthful);
    },
    { submission: { action: async field => { await this.submit(field().value()); return undefined; } } },
  );

  private async submit({ truthful: _, ...input }: Draft) {
    this.submitting.set(true);
    this.error.set(null);
    try {
      this.registered.set(await firstValueFrom(this.api.createComplaint(input)));
      afterNextRender(() => this.doneTitle()?.nativeElement.focus(), { injector: this.injector });
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.submitting.set(false);
    }
  }
}
