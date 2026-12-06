/**
 * Rendimiento en Blender Benchmark (Blender Open Data) de los procesadores y tarjetas gráficas del catálogo.
 * Es una foto fija: medianas de resultados públicos consultadas el 4/11/2026. Solo se da un puntaje con al menos 30 envíos.
 * CPU y GPU usan escalas distintas: se comparan solo dentro de la misma categoría.
 * @module
 */
export interface Benchmark {
  /** Nombre del dispositivo en Blender Open Data. */
  device: string;
  /** Puntaje mediano (más alto es mejor), o `null` si hay menos de 30 envíos. */
  score: number | null;
  submissions: number;
}

export const BENCHMARK_DATE = '4/11/2026';
export const MIN_SUBMISSIONS = 30;

export const benchmarks: Readonly<Record<string, Benchmark>> = {
  'ryzen5-9600x': { device: 'AMD Ryzen 5 9600X 6-Core Processor', score: 243.61, submissions: 708 },
  'ryzen7-9700x': { device: 'AMD Ryzen 7 9700X 8-Core Processor', score: 309.54, submissions: 1206 },
  'ryzen7-9800x3d': { device: 'AMD Ryzen 7 9800X3D 8-Core Processor', score: 329.51, submissions: 2842 },
  'ryzen9-9950x': { device: 'AMD Ryzen 9 9950X 16-Core Processor', score: 621.91, submissions: 2251 },
  'core-ultra5-245k': { device: 'Intel Core Ultra 5 245K', score: null, submissions: 0 },
  'core-ultra7-265k': { device: 'Intel Core Ultra 7 265K', score: null, submissions: 1 },
  'core-i5-14400f': { device: 'Intel Core i5-14400F', score: null, submissions: 0 },
  'rtx5060-asus-dual': { device: 'NVIDIA GeForce RTX 5060', score: 3694.15, submissions: 761 },
  'rtx5070-msi-ventus': { device: 'NVIDIA GeForce RTX 5070', score: 6105.16, submissions: 1976 },
  'rtx5070ti-gigabyte': { device: 'NVIDIA GeForce RTX 5070 Ti', score: 7617.92, submissions: 3120 },
  'rtx5080-asus-tuf': { device: 'NVIDIA GeForce RTX 5080', score: 9146.72, submissions: 3855 },
  'rx9070xt-sapphire': { device: 'AMD Radeon RX 9070 XT', score: 3299.63, submissions: 1854 },
};

/** Página del dispositivo en Blender Open Data, o la búsqueda si no tiene página propia. */
export function benchmarkSource(benchmark: Benchmark): string {
  const name = encodeURIComponent(benchmark.device);
  return benchmark.score === null
    ? `https://opendata.blender.org/benchmarks/query/?device_name=${name}&group_by=device_name`
    : `https://opendata.blender.org/devices/${name}/`;
}
