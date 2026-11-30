import { Component, inject, input, signal } from '@angular/core';
import { email, form, FormField, FormRoot, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../core/api';
import { AuthStore } from '../core/auth-store';

@Component({
  selector: 'app-login',
  imports: [RouterLink, FormField, FormRoot],
  template: `
    <div class="container page-head narrow">
      <h1>Ingresar</h1>
      <p class="lead">Con tu cuenta ves tus pedidos y el checkout se completa con tus datos. También puedes comprar como invitado.</p>
    </div>
    <div class="container narrow section" style="padding-top: 0">
      <form [formRoot]="credentials" class="card stack">
        <div class="field">
          <label for="email">Correo electrónico</label>
          <input id="email" class="input" type="email" autocomplete="email" [formField]="credentials.email">
          @if (credentials.email().touched() && credentials.email().invalid()) { <p class="field-error">Indica un correo válido.</p> }
        </div>
        <div class="field">
          <label for="password">Contraseña</label>
          <input id="password" class="input" type="password" autocomplete="current-password" [formField]="credentials.password">
          @if (credentials.password().touched() && credentials.password().invalid()) { <p class="field-error">Indica tu contraseña.</p> }
        </div>
        @if (error(); as message) { <div class="notice notice--error" role="alert"><p>{{ message }}</p></div> }
        <button type="submit" class="btn btn--primary btn--block" [disabled]="submitting()">{{ submitting() ? 'Ingresando…' : 'Ingresar' }}</button>
        <p class="small">¿No tienes cuenta? <a routerLink="/registro" [queryParams]="volver() ? { volver: volver() } : {}">Crea una</a>.</p>
      </form>
    </div>
  `,
  styles: `
    .narrow { max-width: 560px; }
    .stack { gap: 16px; }
  `,
})
export default class Login {
  readonly volver = input<string>();
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly credentials = form(
    signal({ email: '', password: '' }),
    path => {
      required(path.email);
      email(path.email);
      required(path.password);
    },
    { submission: { action: async field => { await this.submit(field().value()); return undefined; } } },
  );

  private async submit({ email, password }: { email: string; password: string }) {
    this.submitting.set(true);
    this.error.set(null);
    try {
      await this.auth.login(email, password);
      await this.router.navigateByUrl(safeReturn(this.volver()) ?? (this.auth.isAdmin() ? '/admin/catalogo' : '/cuenta'));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.submitting.set(false);
    }
  }
}

/** Solo rutas internas: evita redirigir a otro sitio con `?volver=https://…`. */
export function safeReturn(url: string | undefined): string | null {
  return url && url.startsWith('/') && !url.startsWith('//') ? url : null;
}
