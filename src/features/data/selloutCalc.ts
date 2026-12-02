import type { Catalogo, Linha } from './catalog';
import { LINHAS } from './catalog';
import type { Competencia, LinhaMes, Mes, PedidosMes } from './salesMonth';
import { diasNoMes } from './salesMonth';

/**
 * Regras do Sell Out (uma só fonte de verdade para Resumo, Gerencial e Clientes):
 * - Faturado = VENDA com situação FATURADO; A faturar = VENDA com A_FATURAR.
 * - Sell out (realizado) = Faturado + A faturar.
 * - Devoluções e trocas já vêm negativas do motor; Bonificação fica fora do sell out.
 * - Positivado = cliente com venda faturada no mês (soma > 0);
 *   a positivar = cliente que só tem venda a faturar.
 */
export const isFat = (l: LinhaMes) =>
  l.classe === 'VENDA' && l.sit === 'FATURADO';
export const isAFat = (l: LinhaMes) =>
  l.classe === 'VENDA' && l.sit !== 'FATURADO';

/** Código comparável (números sem zeros à esquerda). */
export const normCod = (v: string) =>
  /^\d+$/.test(v.trim()) ? v.trim().replace(/^0+/, '') || '0' : v.trim();

export type Filtro = { equipe?: string; vendedor?: string };
export function filtrar<T extends { equipe: string; vend: string }>(
  list: T[],
  f: Filtro,
): T[] {
  if (!f.equipe && !f.vendedor) return list;
  const e = f.equipe ? normCod(f.equipe) : null;
  const v = f.vendedor ? normCod(f.vendedor) : null;
  return list.filter(
    (x) => (!e || normCod(x.equipe) === e) && (!v || normCod(x.vend) === v),
  );
}

export type Totais = {
  faturado: number;
  aFaturar: number;
  realizado: number;
  devolucoes: number;
  trocas: number;
  bonificacoes: number;
  liquido: number;
  positivados: number;
  aPositivar: number;
  pedidos: number;
  ticketMedio: number | null;
  /** Margem bruta sobre a venda faturada com custo conhecido (sem ST). */
  margem: number | null;
  lucroBruto: number;
  /** Parte da venda faturada que tem custo no motor Produtos (0–1). */
  coberturaCusto: number;
};

function positivacao(linhas: LinhaMes[]) {
  const fat = new Map<string, number>();
  const tot = new Map<string, number>();
  for (const l of linhas) {
    if (l.classe !== 'VENDA' || !l.cnpj) continue;
    tot.set(l.cnpj, (tot.get(l.cnpj) ?? 0) + l.valor);
    if (isFat(l)) fat.set(l.cnpj, (fat.get(l.cnpj) ?? 0) + l.valor);
  }
  const pos = new Set([...fat].filter(([, v]) => v > 0).map(([k]) => k));
  const todos = new Set([...tot].filter(([, v]) => v > 0).map(([k]) => k));
  return { pos, todos };
}

export function totais(
  linhas: LinhaMes[],
  pedidos: PedidosMes[],
  catalogo?: Catalogo,
): Totais {
  let faturado = 0;
  let aFaturar = 0;
  let devolucoes = 0;
  let trocas = 0;
  let bonificacoes = 0;
  let receitaComCusto = 0;
  let custo = 0;
  for (const l of linhas) {
    if (isFat(l)) {
      faturado += l.valor;
      const p = catalogo?.porChave.get(l.produto);
      if (p && p.custo > 0 && l.qtd > 0) {
        receitaComCusto += l.valor - l.st;
        custo += p.custo * l.qtd;
      }
    } else if (isAFat(l)) aFaturar += l.valor;
    else if (l.classe === 'DEVOLUCAO') devolucoes += l.valor;
    else if (l.classe === 'TROCA') trocas += l.valor;
    else if (l.classe === 'BONIFICACAO') bonificacoes += l.valor;
  }
  const { pos, todos } = positivacao(linhas);
  const nPedidos = pedidos
    .filter((p) => p.sit === 'FATURADO')
    .reduce((s, p) => s + p.pedidos, 0);
  return {
    faturado,
    aFaturar,
    realizado: faturado + aFaturar,
    devolucoes,
    trocas,
    bonificacoes,
    liquido: faturado + devolucoes,
    positivados: pos.size,
    aPositivar: [...todos].filter((c) => !pos.has(c)).length,
    pedidos: nPedidos,
    ticketMedio: nPedidos ? faturado / nPedidos : null,
    margem: receitaComCusto > 0 ? 1 - custo / receitaComCusto : null,
    lucroBruto: receitaComCusto - custo,
    coberturaCusto: faturado > 0 ? receitaComCusto / faturado : 0,
  };
}

/** Totais até um dia do mês (comparação justa com o mês corrente). */
export const ateDia = <T extends { dia: number }>(list: T[], dia: number) =>
  list.filter((x) => x.dia <= dia);

export const ultimoDiaComMovimento = (m: Mes) =>
  m.linhas.reduce((max, l) => (l.dia > max ? l.dia : max), 0);

export type Dia = {
  dia: number;
  sellOut: number | null;
  faturado: number | null;
  positivados: number | null;
  positivadosFat: number | null;
  /** Variação do sell out contra o mesmo dia do mês anterior (%). */
  variacao: number | null;
};

export function porDia(
  c: Competencia,
  linhas: LinhaMes[],
  ultimoDia: number,
  anterior?: LinhaMes[],
): Dia[] {
  const n = diasNoMes(c);
  const so = new Array<number>(n + 1).fill(0);
  const fat = new Array<number>(n + 1).fill(0);
  const pos = Array.from({ length: n + 1 }, () => new Set<string>());
  const posF = Array.from({ length: n + 1 }, () => new Set<string>());
  for (const l of linhas) {
    if (l.classe !== 'VENDA' || l.dia < 1 || l.dia > n) continue;
    so[l.dia]! += l.valor;
    if (l.cnpj) pos[l.dia]!.add(l.cnpj);
    if (isFat(l)) {
      fat[l.dia]! += l.valor;
      if (l.cnpj) posF[l.dia]!.add(l.cnpj);
    }
  }
  const ant = new Array<number>(32).fill(0);
  for (const l of anterior ?? [])
    if (l.classe === 'VENDA' && l.dia >= 1 && l.dia <= 31)
      ant[l.dia]! += l.valor;
  return Array.from({ length: n }, (_, i) => {
    const d = i + 1;
    if (d > ultimoDia)
      return {
        dia: d,
        sellOut: null,
        faturado: null,
        positivados: null,
        positivadosFat: null,
        variacao: null,
      };
    const base = ant[d] ?? 0;
    return {
      dia: d,
      sellOut: so[d]!,
      faturado: fat[d]!,
      positivados: pos[d]!.size,
      positivadosFat: posF[d]!.size,
      variacao:
        anterior && base > 0 && so[d]! !== 0 ? (so[d]! / base - 1) * 100 : null,
    };
  });
}

export type LinhaResultado = {
  linha: Linha;
  faturado: number;
  aFaturar: number;
  share: number;
  positivados: number;
  margem: number | null;
};

export function porLinha(
  linhas: LinhaMes[],
  catalogo: Catalogo,
): LinhaResultado[] {
  const acc = new Map<
    Linha,
    { fat: number; afat: number; pos: Set<string>; rec: number; custo: number }
  >();
  for (const l of linhas) {
    if (l.classe !== 'VENDA') continue;
    const p = catalogo.porChave.get(l.produto);
    const linha = p?.linha ?? 'Outros';
    const a = acc.get(linha) ?? {
      fat: 0,
      afat: 0,
      pos: new Set<string>(),
      rec: 0,
      custo: 0,
    };
    if (isFat(l)) {
      a.fat += l.valor;
      if (l.cnpj && l.valor > 0) a.pos.add(l.cnpj);
      if (p && p.custo > 0 && l.qtd > 0) {
        a.rec += l.valor - l.st;
        a.custo += p.custo * l.qtd;
      }
    } else a.afat += l.valor;
    acc.set(linha, a);
  }
  const total = [...acc.values()].reduce((s, a) => s + a.fat, 0);
  const ordem: Linha[] = [...LINHAS, 'Outros'];
  return ordem
    .filter((linha) => acc.has(linha))
    .map((linha) => {
      const a = acc.get(linha)!;
      return {
        linha,
        faturado: a.fat,
        aFaturar: a.afat,
        share: total ? (a.fat / total) * 100 : 0,
        positivados: a.pos.size,
        margem: a.rec > 0 ? 1 - a.custo / a.rec : null,
      };
    });
}

/** Faturado por linha (para tendência e crescimento entre meses). */
export function faturadoPorLinha(
  linhas: LinhaMes[],
  catalogo: Catalogo,
): Map<Linha, number> {
  const out = new Map<Linha, number>();
  for (const l of linhas) {
    if (!isFat(l)) continue;
    const linha = catalogo.porChave.get(l.produto)?.linha ?? 'Outros';
    out.set(linha, (out.get(linha) ?? 0) + l.valor);
  }
  return out;
}

export type Agregado = {
  faturado: number;
  aFaturar: number;
  devolucoes: number;
  positivados: number;
  ultimoDia: number;
};

/** Agrega por uma chave (vendedor, equipe, cliente…). */
export function agruparPor(
  linhas: LinhaMes[],
  chave: (l: LinhaMes) => string,
): Map<string, Agregado> {
  const out = new Map<string, Agregado & { clientes: Map<string, number> }>();
  for (const l of linhas) {
    const k = chave(l);
    const a = out.get(k) ?? {
      faturado: 0,
      aFaturar: 0,
      devolucoes: 0,
      positivados: 0,
      ultimoDia: 0,
      clientes: new Map<string, number>(),
    };
    if (isFat(l)) {
      a.faturado += l.valor;
      if (l.cnpj)
        a.clientes.set(l.cnpj, (a.clientes.get(l.cnpj) ?? 0) + l.valor);
    } else if (isAFat(l)) a.aFaturar += l.valor;
    else if (l.classe === 'DEVOLUCAO') a.devolucoes += l.valor;
    if (l.classe === 'VENDA' && l.dia > a.ultimoDia) a.ultimoDia = l.dia;
    out.set(k, a);
  }
  const result = new Map<string, Agregado>();
  for (const [k, a] of out)
    result.set(k, {
      faturado: a.faturado,
      aFaturar: a.aFaturar,
      devolucoes: a.devolucoes,
      positivados: [...a.clientes.values()].filter((v) => v > 0).length,
      ultimoDia: a.ultimoDia,
    });
  return result;
}

/** Dias úteis (segunda a sábado) do mês e quantos já passaram até `dia`. */
export function ritmo(c: Competencia, dia: number) {
  const n = diasNoMes(c);
  let total = 0;
  let passados = 0;
  for (let d = 1; d <= n; d += 1) {
    const wd = new Date(Date.UTC(c.ano, c.mes - 1, d)).getUTCDay();
    if (wd === 0) continue;
    total += 1;
    if (d <= dia) passados += 1;
  }
  return { total, passados, fracao: total ? passados / total : 0 };
}

/** Situação contra a meta, considerando quanto do mês já passou. */
export function statusMeta(
  realizado: number,
  meta: number | null,
  fracaoMes: number,
): 'NO RITMO' | 'ATENÇÃO' | 'CRÍTICO' | 'SEM META' {
  if (!meta || meta <= 0) return 'SEM META';
  const esperado = meta * Math.max(fracaoMes, 0.01);
  const r = realizado / esperado;
  if (r >= 0.95) return 'NO RITMO';
  if (r >= 0.8) return 'ATENÇÃO';
  return 'CRÍTICO';
}
