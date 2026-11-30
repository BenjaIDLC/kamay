import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthStore } from './core/auth-store';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a class="skip-link" href="#main">Saltar al contenido</a>
    <header class="site-header">
      <div class="container site-header__inner">
        <a routerLink="/" class="logo" aria-label="Kamay, inicio">KAMAY</a>
        <nav aria-label="Principal">
          <ul class="nav">
            <li><a routerLink="/equipos" routerLinkActive="is-active" ariaCurrentWhenActive="page">Equipos</a></li>
            <li><a routerLink="/componentes" routerLinkActive="is-active" ariaCurrentWhenActive="page">Componentes</a></li>
            <li><a routerLink="/configurador" routerLinkActive="is-active" ariaCurrentWhenActive="page">Armar</a></li>
            @if (auth.isAdmin()) {
              <li><a routerLink="/pedidos" routerLinkActive="is-active" ariaCurrentWhenActive="page">Pedidos</a></li>
              <li><a routerLink="/admin/catalogo" routerLinkActive="is-active" ariaCurrentWhenActive="page">Catálogo</a></li>
            }
            @if (auth.user()) {
              <li><a routerLink="/cuenta" routerLinkActive="is-active" ariaCurrentWhenActive="page">Mi cuenta</a></li>
            } @else {
              <li><a routerLink="/ingresar" routerLinkActive="is-active" ariaCurrentWhenActive="page">Ingresar</a></li>
            }
            <li><a routerLink="/asesor" class="nav__cta" routerLinkActive="is-active" ariaCurrentWhenActive="page">Asesor IA</a></li>
          </ul>
        </nav>
      </div>
    </header>
    <main id="main" tabindex="-1">
      <router-outlet />
    </main>
    <footer class="site-footer">
      <div class="container site-footer__inner">
        <p><strong>KAMAY</strong> · Proyecto integrador. Prototipo académico.</p>
        <p>Precios referenciales en soles, IGV incluido. El pago, el ensamblaje y la entrega son simulados.</p>
        <p><a routerLink="/privacidad">Política de privacidad</a></p>
      </div>
    </footer>
  `,
})
export class App {
  protected readonly auth = inject(AuthStore);
}
