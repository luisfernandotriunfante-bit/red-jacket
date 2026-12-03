import type { BaseRow } from '../../engines/core/types';
import { num, text } from './bases';

/** Linhas comerciais usadas no Sell Out (mesmas do sistema antigo). */
export const LINHAS = [
  'Creme Dental',
  'Esc + Enx + Fio',
  'Sabonetes',
  'Hair',
  'Limpeza',
] as const;
export type Linha = (typeof LINHAS)[number] | 'Outros';

const up = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** Classifica pela subcategoria da indústria e, se faltar, pela descrição. */
export function linhaComercial(p: {
  descricao?: string;
  categoria?: string;
  subcategoria?: string;
}): Linha {
  const sub = up(p.subcategoria ?? '');
  const cat = up(p.categoria ?? '');
  const d = up(p.descricao ?? '');
  const all = `${sub} ${cat}`;
  if (/TOOTHPASTE|CREME DENTAL|DENTIFRIC/.test(all)) return 'Creme Dental';
  if (
    /MANUAL TB|TOOTHBRUSH|ESCOVA|MOUTHWASH|ENXAG|INTERDENTAL|FLOSS|FIO DENTAL/.test(
      all,
    )
  )
    return 'Esc + Enx + Fio';
  if (/BAR SOAP|LIQUID SOAP|HAND SOAP|BODY WASH|SABONETE/.test(all))
    return 'Sabonetes';
  if (/SHAMPOO|CONDITIONER|CONDICIONADOR|HAIR/.test(all)) return 'Hair';
  if (/CLEAN|LAUNDRY|FABRIC|LIMPEZA|HOME CARE/.test(all)) return 'Limpeza';
  if (/^CD\b/.test(d) || /CREME DENTAL|DENTIFRICIO/.test(d))
    return 'Creme Dental';
  if (
    /^(ED|ENX|ENXAG|FITA DENT|FIO|GD)\b/.test(d) ||
    /ESCOVA DENTAL|ENXAGUANTE|FIO DENTAL/.test(d)
  )
    return 'Esc + Enx + Fio';
  if (/^SAB\b/.test(d) || d.includes('SABONETE')) return 'Sabonetes';
  if (/^(SH|COND|CR PENT|KIT SH)\b/.test(d) || /SHAMPOO|CONDICIONADOR/.test(d))
    return 'Hair';
  if (
    /^(PINHO SOL|LIMP|LAVA ROUPA|AJAX|DESINF|DESENG)\b/.test(d) ||
    /LIMPADOR|DESINFETANTE/.test(d)
  )
    return 'Limpeza';
  return 'Outros';
}

export type Produto = {
  chave: string;
  ean: string;
  codprod: string;
  descricao: string;
  categoria: string;
  subcategoria: string;
  marca: string;
  subBrand: string;
  linha: Linha;
  /** Custo financeiro unitário (para margem). */
  custo: number;
  ativo: boolean;
  row: BaseRow;
};

export type Catalogo = {
  porChave: Map<string, Produto>;
  lista: Produto[];
};

/** Índice do motor Produtos pela mesma chave usada no Sell Out (EAN, ou "COD:" + código). */
export function montarCatalogo(rows: BaseRow[]): Catalogo {
  const porChave = new Map<string, Produto>();
  const lista: Produto[] = [];
  for (const row of rows) {
    const ean = text(row, 'ean');
    const codprod = text(row, 'codprod');
    const p: Produto = {
      chave: ean || `COD:${codprod}`,
      ean,
      codprod,
      descricao: text(row, 'descricao') || text(row, 'desc_industria'),
      categoria:
        text(row, 'ind_categoria') ||
        text(row, 'sort_categoria') ||
        text(row, 'departamento'),
      subcategoria:
        text(row, 'ind_subcategoria') || text(row, 'sort_subcategoria'),
      marca: text(row, 'ind_marca') || text(row, 'sort_marca'),
      subBrand: text(row, 'sub_brand') || text(row, 'ind_submarca'),
      linha: 'Outros',
      custo: num(row, 'custo_fin') || num(row, 'custo_real'),
      ativo: text(row, 'ativo') !== 'NAO',
      row,
    };
    p.linha = linhaComercial(p);
    lista.push(p);
    if (ean) porChave.set(ean, p);
    if (codprod) porChave.set(`COD:${codprod}`, p);
    const antigo = text(row, 'cod_antigo');
    if (antigo) porChave.set(`COD:${antigo}`, p);
  }
  return { porChave, lista };
}
