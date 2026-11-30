/** Nombre en español de cada especificación que se escribe como texto o número. */
export const specLabels = {
  socket: 'Socket', cores: 'Núcleos', threads: 'Hilos', watts: 'Potencia (W)', chipset: 'Chipset', formFactor: 'Formato de placa',
  memoryType: 'Tipo de memoria', capacityGb: 'Capacidad (GB)', modules: 'Módulos', speedMts: 'Velocidad (MT/s)', vramGb: 'VRAM (GB)',
  lengthMm: 'Largo (mm)', recommendedPsuWatts: 'Fuente recomendada (W)', interface: 'Interfaz', certification: 'Certificación',
  formFactors: 'Formatos de placa admitidos', maxGpuLengthMm: 'Largo máximo de GPU (mm)', maxCoolerHeightMm: 'Altura máxima de cooler (mm)',
  sockets: 'Sockets compatibles', heightMm: 'Altura (mm)',
} as const;
export type SpecKey = keyof typeof specLabels;

/** Valor legible de una especificación: listas separadas por comas y casillas como Sí/No. */
export function formatSpec(value: string | number | boolean | string[] | undefined): string {
  if (value === undefined) return '—';
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  return String(value);
}
