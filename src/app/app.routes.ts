import { Routes } from '@angular/router';
import { requireAdmin, requireUser } from './core/auth-store';

export const routes: Routes = [
  { path: '', title: 'Kamay · Computadoras armadas para lo que haces', loadComponent: () => import('./pages/home') },
  { path: 'equipos', title: 'Equipos · Kamay', loadComponent: () => import('./pages/builds') },
  { path: 'componentes', title: 'Componentes · Kamay', loadComponent: () => import('./pages/components') },
  { path: 'comparar', title: 'Comparar componentes · Kamay', loadComponent: () => import('./pages/compare') },
  { path: 'configurador', title: 'Arma tu equipo · Kamay', loadComponent: () => import('./pages/configurator') },
  { path: 'asesor', title: 'Asesor IA · Kamay', loadComponent: () => import('./pages/advisor') },
  { path: 'pedido', title: 'Finalizar pedido · Kamay', loadComponent: () => import('./pages/checkout') },
  { path: 'pedidos', title: 'Pedidos · Kamay', canActivate: [requireAdmin], loadComponent: () => import('./pages/orders') },
  { path: 'pedidos/:id', title: 'Seguimiento de pedido · Kamay', loadComponent: () => import('./pages/order') },
  { path: 'ingresar', title: 'Ingresar · Kamay', loadComponent: () => import('./pages/login') },
  { path: 'registro', title: 'Crear cuenta · Kamay', loadComponent: () => import('./pages/register') },
  { path: 'cuenta', title: 'Mi cuenta · Kamay', canActivate: [requireUser], loadComponent: () => import('./pages/account') },
  { path: 'admin', title: 'Panel de administración · Kamay', canActivate: [requireAdmin], loadComponent: () => import('./pages/dashboard') },
  { path: 'admin/reclamos', title: 'Reclamaciones (administración) · Kamay', canActivate: [requireAdmin], loadComponent: () => import('./pages/admin-complaints') },
  { path: 'admin/catalogo', title: 'Catálogo (administración) · Kamay', canActivate: [requireAdmin], loadComponent: () => import('./pages/admin-catalog') },
  { path: 'libro-de-reclamaciones', title: 'Libro de Reclamaciones · Kamay', loadComponent: () => import('./pages/complaint-book') },
  { path: 'libro-de-reclamaciones/:token', title: 'Hoja de reclamación · Kamay', loadComponent: () => import('./pages/complaint') },
  { path: 'privacidad', title: 'Política de privacidad · Kamay', loadComponent: () => import('./pages/privacy') },
  { path: '**', redirectTo: '' },
];
