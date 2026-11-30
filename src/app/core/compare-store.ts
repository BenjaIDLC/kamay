import { computed, inject, Service, signal } from '@angular/core';
import type { Part } from './api';
import { CatalogStore } from './catalog-store';

/** Máximo de componentes que se comparan a la vez. */
export const MAX_COMPARE = 3;

/**
 * Componentes elegidos para comparar: hasta 3 de una misma categoría (RF-32).
 * Elegir uno de otra categoría empieza una comparación nueva.
 */
@Service()
export class CompareStore {
  private readonly catalog = inject(CatalogStore);
  readonly ids = signal<string[]>([]);
  readonly parts = computed(() => this.ids().map(id => this.catalog.part(id)).filter((part): part is Part => !!part));
  readonly category = computed(() => this.parts()[0]?.category ?? null);
  readonly full = computed(() => this.ids().length >= MAX_COMPARE);

  has(part: Part) {
    return this.ids().includes(part.id);
  }

  /** Quita o agrega el componente y devuelve un mensaje para anunciar a los lectores de pantalla. */
  toggle(part: Part): string {
    if (this.has(part)) {
      this.ids.update(ids => ids.filter(id => id !== part.id));
      return `${part.name} quitado de la comparación.`;
    }
    if (this.category() && this.category() !== part.category) {
      this.ids.set([part.id]);
      return `Comparación nueva: ${part.name}. Solo se comparan componentes de la misma categoría.`;
    }
    if (this.full()) return `Ya hay ${MAX_COMPARE} componentes para comparar. Quita uno primero.`;
    this.ids.update(ids => [...ids, part.id]);
    return `${part.name} añadido a la comparación (${this.ids().length} de ${MAX_COMPARE}).`;
  }

  clear() {
    this.ids.set([]);
  }
}
