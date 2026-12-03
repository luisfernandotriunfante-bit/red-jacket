import { loadBaseRows } from '../../engines/storage';
import type { BaseRow } from '../../engines/core/types';

/**
 * Bases pequenas dos motores (Produtos, Clientes, Cortes, Compras, Roteiro), lidas uma vez
 * por sessão e compartilhadas entre as telas. Movimentações não passa por aqui: é lida por
 * competência (ver salesMonth.ts).
 */
const cache = new Map<string, Promise<BaseRow[]>>();

export function loadBase(engine: string): Promise<BaseRow[]> {
  let pending = cache.get(engine);
  if (!pending) {
    pending = loadBaseRows(engine).catch((error: unknown) => {
      cache.delete(engine);
      throw error;
    });
    cache.set(engine, pending);
  }
  return pending;
}

/** Esquece as bases lidas (ex.: depois de reprocessar um motor). */
export function forgetBases() {
  cache.clear();
}

export const text = (row: BaseRow | undefined, key: string) => {
  const v = row?.[key];
  return v === null || v === undefined ? '' : String(v);
};
export const num = (row: BaseRow | undefined, key: string) => {
  const v = row?.[key];
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};
