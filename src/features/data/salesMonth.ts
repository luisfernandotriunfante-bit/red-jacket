import { supabase } from '../auth/supabase';

/** Uma linha do mês agregada no banco (função sellout_mes). */
export type LinhaMes = {
  dia: number;
  cnpj: string;
  vend: string;
  equipe: string;
  produto: string;
  classe: string;
  sit: string;
  valor: number;
  qtd: number;
  st: number;
};
export type PedidosMes = {
  dia: number;
  cnpj: string;
  vend: string;
  equipe: string;
  sit: string;
  pedidos: number;
};
export type Mes = {
  ano: number;
  mes: number;
  run: string | null;
  linhas: LinhaMes[];
  pedidos: PedidosMes[];
};
export type Competencia = { ano: number; mes: number };

export const compKey = (c: Competencia) =>
  `${c.ano}-${String(c.mes).padStart(2, '0')}`;
export function somaMeses(c: Competencia, delta: number): Competencia {
  const i = c.ano * 12 + (c.mes - 1) + delta;
  return { ano: Math.floor(i / 12), mes: (i % 12) + 1 };
}
export const diasNoMes = (c: Competencia) =>
  new Date(Date.UTC(c.ano, c.mes, 0)).getUTCDate();
const NOMES = [
  'JAN',
  'FEV',
  'MAR',
  'ABR',
  'MAI',
  'JUN',
  'JUL',
  'AGO',
  'SET',
  'OUT',
  'NOV',
  'DEZ',
];
export const nomeMes = (c: Competencia) => `${NOMES[c.mes - 1]}/${c.ano}`;

const asNum = (v: unknown) => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};
const asStr = (v: unknown): string =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';

/** Converte a resposta do banco (arrays posicionais) em objetos tipados. */
export function lerMes(raw: unknown, c: Competencia): Mes {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const linhas = Array.isArray(o.linhas) ? (o.linhas as unknown[][]) : [];
  const pedidos = Array.isArray(o.pedidos) ? (o.pedidos as unknown[][]) : [];
  return {
    ano: c.ano,
    mes: c.mes,
    run: typeof o.run === 'string' ? o.run : null,
    linhas: linhas.map((a) => ({
      dia: asNum(a[0]),
      cnpj: asStr(a[1]),
      vend: asStr(a[2]),
      equipe: asStr(a[3]),
      produto: asStr(a[4]),
      classe: asStr(a[5]),
      sit: asStr(a[6]),
      valor: asNum(a[7]),
      qtd: asNum(a[8]),
      st: asNum(a[9]),
    })),
    pedidos: pedidos.map((a) => ({
      dia: asNum(a[0]),
      cnpj: asStr(a[1]),
      vend: asStr(a[2]),
      equipe: asStr(a[3]),
      sit: asStr(a[4]),
      pedidos: asNum(a[5]),
    })),
  };
}

const cache = new Map<string, Promise<Mes>>();

/** Movimento de uma competência (lido uma vez por sessão). */
export function carregarMes(c: Competencia): Promise<Mes> {
  const key = compKey(c);
  let pending = cache.get(key);
  if (!pending) {
    pending = (async () => {
      if (!supabase) throw new Error('Supabase não configurado.');
      const r = await supabase.rpc('sellout_mes', {
        p_ano: c.ano,
        p_mes: c.mes,
      });
      if (r.error) throw new Error(r.error.message);
      return lerMes(r.data, c);
    })().catch((error: unknown) => {
      cache.delete(key);
      throw error;
    });
    cache.set(key, pending);
  }
  return pending;
}

let ultima: Promise<Competencia | null> | null = null;

/**
 * Competência mais recente com movimento: procura do mês seguinte ao de hoje para trás.
 * Nada preso a datas: com arquivos de teste antigos, acha o último mês que eles trazem.
 */
export function ultimaCompetencia(): Promise<Competencia | null> {
  if (!ultima) {
    ultima = (async () => {
      const hoje = new Date();
      let c = somaMeses(
        { ano: hoje.getFullYear(), mes: hoje.getMonth() + 1 },
        1,
      );
      for (let i = 0; i < 24; i += 1) {
        const m = await carregarMes(c);
        if (m.linhas.length) return c;
        c = somaMeses(c, -1);
      }
      return null;
    })().catch((error: unknown) => {
      ultima = null;
      throw error;
    });
  }
  return ultima;
}
