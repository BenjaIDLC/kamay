import { computed, inject, Service, signal } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api, type User } from './api';

/**
 * Sesión del usuario. La cookie es httpOnly (el frontend no la ve): el estado se obtiene de `/api/auth/me` al arrancar.
 * El servidor decide los permisos; aquí solo se usa para mostrar u ocultar opciones.
 */
@Service()
export class AuthStore {
  private readonly api = inject(Api);
  readonly user = signal<User | null>(null);
  readonly isAdmin = computed(() => this.user()?.role === 'administrador');
  /** Se resuelve cuando ya se sabe si hay sesión; lo esperan los guards de ruta. */
  readonly ready: Promise<void> = firstValueFrom(this.api.me())
    .then(({ user }) => this.user.set(user), () => this.user.set(null));

  async login(email: string, password: string) {
    this.user.set((await firstValueFrom(this.api.login({ email, password }))).user);
  }

  async register(input: { name: string; email: string; password: string; acceptPrivacy: boolean }) {
    this.user.set((await firstValueFrom(this.api.register(input))).user);
  }

  async logout() {
    await firstValueFrom(this.api.logout());
    this.user.set(null);
  }

  async updateProfile(input: { name: string; phone: string; ruc: string; businessName: string }) {
    this.user.set((await firstValueFrom(this.api.updateProfile(input))).user);
  }
}

/** Exige sesión; si no hay, lleva a «Ingresar» y vuelve después. */
export const requireUser: CanActivateFn = async (_route, state) => {
  // inject() solo funciona antes del primer await.
  const auth = inject(AuthStore);
  const router = inject(Router);
  await auth.ready;
  return auth.user() ? true : router.createUrlTree(['/ingresar'], { queryParams: { volver: state.url } });
};

/** Exige el rol administrador. */
export const requireAdmin: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  await auth.ready;
  if (!auth.user()) return router.createUrlTree(['/ingresar'], { queryParams: { volver: state.url } });
  return auth.isAdmin() ? true : router.createUrlTree(['/cuenta']);
};
