import { Component, inject, input, signal } from '@angular/core';
import { email, form, FormField, FormRoot, maxLength, minLength, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../core/api';
import { AuthStore } from '../core/auth-store';
import { safeReturn } from './login';

type Registration = { name: string; email: string; password: string; acceptPrivacy: boolean };

@Component({
  selector: 'app-register',
  imports: [RouterLink, FormField, FormRoot],
  template: `
    <div class="container page-head narrow">
      <h1>Crear cuenta</h1>
      <p class="lead">Solo pedimos tu nombre, tu correo y una contraseña. Los datos de factura los agregas después, si los necesitas.</p>
    </div>
    <div class="container narrow section" style="padding-top: 0">
      <form [formRoot]="account" class="card stack">
        <div class="field">
          <label for="name">Nombre completo</label>
          <input id="name" class="input" autocomplete="name" [formField]="account.name">
          @if (account.name().touched() && account.name().invalid()) { <p class="field-error">Indica tu nombre (hasta 100 caracteres).</p> }
        </div>
        <div class="field">
          <label for="email">Correo electrónico</label>
          <input id="email" class="input" type="email" autocomplete="email" [formField]="account.email">
          @if (account.email().touched() && account.email().invalid()) { <p class="field-error">Indica un correo válido.</p> }
        </div>
        <div class="field">
          <label for="password">Contraseña</label>
          <input id="password" class="input" type="password" autocomplete="new-password" aria-describedby="password-hint" [formField]="account.password">
          <p id="password-hint" class="small muted">Entre 8 y 128 caracteres.</p>
          @if (account.password().touched() && account.password().invalid()) { <p class="field-error">La contraseña debe tener entre 8 y 128 caracteres.</p> }
        </div>
        <div class="check">
          <input id="privacy" type="checkbox" [formField]="account.acceptPrivacy">
          <label for="privacy">He leído y acepto la <a routerLink="/privacidad" target="_blank">política de privacidad</a> (se abre en otra pestaña).</label>
        </div>
        @if (account.acceptPrivacy().touched() && account.acceptPrivacy().invalid()) { <p class="field-error">Debes aceptar la política de privacidad.</p> }
        @if (error(); as message) { <div class="notice notice--error" role="alert"><p>{{ message }}</p></div> }
        <button type="submit" class="btn btn--primary btn--block" [disabled]="submitting()">{{ submitting() ? 'Creando cuenta…' : 'Crear cuenta' }}</button>
        <p class="small">¿Ya tienes cuenta? <a routerLink="/ingresar" [queryParams]="volver() ? { volver: volver() } : {}">Ingresa</a>.</p>
      </form>
    </div>
  `,
  styles: `
    .narrow { max-width: 560px; }
    .stack { gap: 16px; }
  `,
})
export default class Register {
  readonly volver = input<string>();
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly account = form(
    signal<Registration>({ name: '', email: '', password: '', acceptPrivacy: false }),
    path => {
      required(path.name);
      maxLength(path.name, 100);
      required(path.email);
      email(path.email);
      required(path.password);
      minLength(path.password, 8);
      maxLength(path.password, 128);
      required(path.acceptPrivacy);
    },
    { submission: { action: async field => { await this.submit(field().value()); return undefined; } } },
  );

  private async submit(value: Registration) {
    this.submitting.set(true);
    this.error.set(null);
    try {
      await this.auth.register(value);
      await this.router.navigateByUrl(safeReturn(this.volver()) ?? '/cuenta');
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.submitting.set(false);
    }
  }
}
