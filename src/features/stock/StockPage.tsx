import {
  AlertTriangle,
  Boxes,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  FileText,
  PackageCheck,
  ReceiptText,
  Search,
  Star,
  Truck,
  WalletCards,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { BaseRow } from '../../engines/core/types';
import { loadBase } from '../data/bases';
import { carregarMes, somaMeses, ultimaCompetencia } from '../data/salesMonth';
import styles from './StockPage.module.css';

type StockItem = {
  id: string;
  description: string;
  category: string;
  subbrand: string;
  brand: string;
  available: number;
  reserved: number;
  cost: number;
  price: number;
  priceNoSt: number;
  priceWithSt: number;
  sales: number;
  turnover: number;
  inTransit: number;
  transitValue: number;
  curve: string;
  coverage: number;
  ean: string;
  supplierCode: string;
  factoryCode: string;
  boxFactor: number;
  blocked: number;
  costNoSt: number;
  costWithSt: number;
  weight: string;
  pack: string;
  assortment: string;
  lastYearSales: number;
  damaged: number;
  launch: string;
  lastEntry: {
    date: string;
    note: string;
    qty: number;
    unitCost: number;
    supplier: string;
  } | null;
};
const money = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 2,
});
const number = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 2,
});
const compact = (value: number) =>
  value >= 1_000_000
    ? `R$ ${(value / 1_000_000).toFixed(2).replace('.', ',')} mi`
    : value >= 1_000
      ? `R$ ${(value / 1_000).toFixed(2).replace('.', ',')} mil`
      : money.format(value);
const t = (row: BaseRow, key: string) => String(row[key] ?? '');
const n = (row: BaseRow, key: string) => Number(row[key] ?? 0);
const FOCUS_LABELS = [
  'LANÇAMENTO',
  'PACK PROMOCIONAL',
  'PRIORIDADE DE COMPRA',
  'RISCO DE RUPTURA',
];

const demo: StockItem[] = [
  [
    '1001',
    'Creme Dental Total 12',
    'CREME DENTAL',
    'TOTAL',
    'COLGATE',
    2840,
    160,
    6.84,
    12.9,
    1840,
    92,
    620,
    4240,
  ],
  [
    '1002',
    'Escova Dental Slim Soft',
    'ESCOVAS',
    'SLIM SOFT',
    'COLGATE',
    1180,
    90,
    4.12,
    8.9,
    980,
    49,
    480,
    2136,
  ],
  [
    '1003',
    'Enxaguante Plax Fresh Mint',
    'ENXAGUANTE',
    'PLAX',
    'COLGATE',
    760,
    44,
    8.35,
    16.5,
    650,
    31,
    360,
    5940,
  ],
  [
    '1004',
    'Sabonete Palmolive Naturals',
    'SABONETES',
    'NATURALS',
    'PALMOLIVE',
    420,
    60,
    2.48,
    5.9,
    540,
    22,
    720,
    4248,
  ],
  [
    '1005',
    'Shampoo Palmolive 350ml',
    'HAIR CARE',
    'PALMOLIVE',
    'PALMOLIVE',
    180,
    32,
    7.96,
    15.9,
    390,
    13,
    480,
    7632,
  ],
  [
    '1006',
    'Creme Dental Máxima Proteção',
    'CREME DENTAL',
    'MPA',
    'COLGATE',
    0,
    0,
    3.92,
    7.5,
    720,
    34,
    960,
    7200,
  ],
  [
    '1007',
    'Fio Dental Colgate 50m',
    'FIO DENTAL',
    'COLGATE',
    'COLGATE',
    94,
    12,
    4.2,
    8.4,
    210,
    6,
    0,
    0,
  ],
  [
    '1008',
    'Escova Infantil Smiles',
    'ESCOVAS',
    'SMILES',
    'COLGATE',
    0,
    0,
    3.65,
    7.2,
    165,
    9,
    0,
    0,
  ],
].map((item) => ({
  id: String(item[0]),
  description: String(item[1]),
  category: String(item[2]),
  subbrand: String(item[3]),
  brand: String(item[4]),
  available: Number(item[5]),
  reserved: Number(item[6]),
  cost: Number(item[7]),
  price: Number(item[8]),
  priceNoSt: Number(item[8]) * 0.92,
  priceWithSt: Number(item[8]),
  sales: Number(item[9]),
  turnover: Number(item[10]),
  inTransit: Number(item[11]),
  transitValue: Number(item[12]),
  curve: '',
  coverage: Number(item[10]) ? Number(item[5]) / Number(item[10]) : 0,
  ean: `78910${String(item[0]).padStart(8, '0')}`,
  supplierCode: `FOR-${item[0]}`,
  factoryCode: `FAB-${item[0]}`,
  boxFactor: 12,
  blocked: Number(item[6]) * 0.15,
  costNoSt: Number(item[7]) * 0.92,
  costWithSt: Number(item[7]),
  weight: '90 g',
  pack: 'Caixa com 12 unidades',
  assortment: Number(item[5]) > 0 ? 'ATIVO' : 'FORA DO SORTIMENTO',
  lastYearSales: Number(item[9]) * 0.88,
  damaged: 0,
  launch: '',
  lastEntry: null,
}));

const ddmmyyyy = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}/.test(iso)
    ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
    : iso;

/** Vendas do mês (motor Movimentações) por produto: unidades no mês e no mesmo período do ano anterior. */
type SalesByProduct = Map<string, { now: number; lastYear: number }>;

function buildStock(
  products: BaseRow[],
  purchases: BaseRow[],
  salesByProduct: SalesByProduct = new Map(),
): StockItem[] {
  const transit = new Map<string, { qty: number; value: number }>();
  const lastEntry = new Map<string, NonNullable<StockItem['lastEntry']>>();
  purchases.forEach((row) => {
    if (t(row, 'classe') === 'MATERIAL_ALMOXARIFADO') return;
    const keys = [t(row, 'codprod'), t(row, 'ean')].filter(Boolean);
    if (!keys.length) return;
    const inTransit =
      t(row, 'classe') === 'PEDIDO_COLGATE' &&
      (n(row, 'compoe_carteira_aberta') === 1 ||
        (t(row, 'situacao') === 'PEDIDO_FATURADO' &&
          n(row, 'nf_na_entrada') !== 1));
    if (inTransit) {
      const current = transit.get(keys[0]!) ?? { qty: 0, value: 0 };
      current.qty += n(row, 'qtd_un');
      current.value += n(row, 'valor_item');
      keys.forEach((key) => transit.set(key, current));
    }
    if (n(row, 'compoe_compra_recebida') === 1) {
      const date = t(row, 'dt_entrada');
      const previous = lastEntry.get(keys[0]!);
      if (!previous || date > previous.date) {
        const entry = {
          date,
          note: t(row, 'nota'),
          qty: n(row, 'qtd_un'),
          unitCost: n(row, 'p_unit'),
          supplier: t(row, 'cnpj_forn'),
        };
        keys.forEach((key) => lastEntry.set(key, entry));
      }
    }
  });
  const items = products.map((row) => {
    const codprod = t(row, 'codprod');
    const ean = t(row, 'ean');
    const id = codprod || ean;
    const incoming = transit.get(codprod) ??
      transit.get(ean) ?? { qty: 0, value: 0 };
    const available = n(row, 'est_disponivel');
    const turnover = n(row, 'giro_dia');
    const sold =
      salesByProduct.get(ean) ?? salesByProduct.get(`COD:${codprod}`);
    const cost = n(row, 'custo_fin') || n(row, 'custo_real');
    return {
      id,
      description: t(row, 'descricao') || t(row, 'desc_industria'),
      category:
        t(row, 'ind_categoria') ||
        t(row, 'sort_categoria') ||
        t(row, 'departamento') ||
        'SEM CATEGORIA',
      subbrand: t(row, 'sub_brand') || t(row, 'ind_submarca'),
      brand: t(row, 'ind_marca') || t(row, 'sort_marca'),
      available,
      reserved: n(row, 'est_reservado'),
      cost,
      price: n(row, 'pm_preco_com_st'),
      priceNoSt: n(row, 'pm_preco_sem_st') || n(row, 'pm_preco_com_st'),
      priceWithSt: n(row, 'pm_preco_com_st'),
      sales: sold ? sold.now : n(row, 'venda_mes'),
      turnover,
      inTransit: incoming.qty,
      transitValue: incoming.value,
      curve: '',
      coverage: turnover > 0 ? available / turnover : 0,
      ean,
      supplierCode: t(row, 'cod_fornecedor'),
      factoryCode: t(row, 'sku_colgate') || t(row, 'cod_fabricante_286'),
      boxFactor: n(row, 'un_por_caixa') || 1,
      blocked: n(row, 'est_bloqueado'),
      costNoSt: n(row, 'custo_real') || cost,
      costWithSt: cost,
      weight: t(row, 'peso_liq_un') ? `${t(row, 'peso_liq_un')} kg` : '',
      pack: [t(row, 'embalagem'), t(row, 'unidade')]
        .filter(Boolean)
        .join(' · '),
      assortment: t(row, 'status_sortimento'),
      lastYearSales: sold?.lastYear ?? 0,
      damaged: n(row, 'est_avariado'),
      launch: t(row, 'lancamento_lista'),
      lastEntry: lastEntry.get(codprod) ?? lastEntry.get(ean) ?? null,
    };
  });
  const totalSales = items.reduce((sum, item) => sum + item.sales, 0);
  let accumulated = 0;
  [...items]
    .sort((a, b) => b.sales - a.sales)
    .forEach((item) => {
      accumulated += item.sales;
      const share = totalSales ? accumulated / totalSales : 1;
      item.curve =
        item.sales <= 0 ? 'C' : share <= 0.8 ? 'A' : share <= 0.95 ? 'B' : 'C';
    });
  return items;
}

async function loadSalesByProduct(): Promise<SalesByProduct> {
  const comp = await ultimaCompetencia();
  const out: SalesByProduct = new Map();
  if (!comp) return out;
  const [now, lastYear] = await Promise.all([
    carregarMes(comp),
    carregarMes(somaMeses(comp, -12)).catch(() => null),
  ]);
  const day = now.linhas.reduce((max, l) => Math.max(max, l.dia), 0);
  const add = (key: string, field: 'now' | 'lastYear', qty: number) => {
    const current = out.get(key) ?? { now: 0, lastYear: 0 };
    current[field] += qty;
    out.set(key, current);
  };
  now.linhas.forEach(
    (l) => l.classe === 'VENDA' && add(l.produto, 'now', l.qtd),
  );
  lastYear?.linhas.forEach(
    (l) =>
      l.classe === 'VENDA' && l.dia <= day && add(l.produto, 'lastYear', l.qtd),
  );
  return out;
}

export function StockPage() {
  const { section = 'resumo' } = useParams();
  const navigate = useNavigate();
  const view =
    section === 'produtos'
      ? 'PRODUTOS'
      : section === 'itens-de-foco'
        ? 'FOCO'
        : section === 'notas'
          ? 'NOTAS'
          : 'RESUMO';
  const [items, setItems] = useState<StockItem[]>([]);
  const [purchases, setPurchases] = useState<BaseRow[]>([]);
  const [loadState, setLoadState] = useState('carregando');
  const [valueMode, setValueMode] = useState<'CUSTO' | 'VENDA'>('VENDA');
  const [focusItems, setFocusItems] = useState<string[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem('red-jacket:focus-items') ?? '[]',
      ) as string[];
    } catch {
      return [];
    }
  });
  const [focusLabels, setFocusLabels] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(
        localStorage.getItem('red-jacket:focus-labels') ?? '{}',
      ) as Record<string, string>;
    } catch {
      return {};
    }
  });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('TODOS');
  const [curve, setCurve] = useState('TODAS');
  const [category, setCategory] = useState('TODAS');
  const [brand, setBrand] = useState('TODAS');
  const [expanded, setExpanded] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void Promise.all([
      loadBase('produtos'),
      loadBase('compras-industria').catch(() => []),
      loadSalesByProduct().catch(() => new Map() as SalesByProduct),
    ])
      .then(([products, purchaseRows, sales]) => {
        if (!alive) return;
        setPurchases(purchaseRows);
        setItems(buildStock(products, purchaseRows, sales));
        setLoadState('pronto');
      })
      .catch((error: unknown) => {
        if (alive)
          setLoadState(
            `erro: ${error instanceof Error ? error.message : String(error)}`,
          );
      });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    localStorage.setItem('red-jacket:focus-items', JSON.stringify(focusItems));
  }, [focusItems]);
  useEffect(() => {
    localStorage.setItem(
      'red-jacket:focus-labels',
      JSON.stringify(focusLabels),
    );
  }, [focusLabels]);
  const usingDemo = items.length === 0;
  const data = usingDemo ? demo : items;
  const ranked = useMemo(() => {
    const total = data.reduce((s, i) => s + i.sales, 0);
    const ordered = [...data].sort((a, b) => b.sales - a.sales);
    return ordered.map((item, index) => {
      const accumulated = ordered
        .slice(0, index + 1)
        .reduce((sum, current) => sum + current.sales, 0);
      return {
        ...item,
        curve:
          item.curve ||
          (total && accumulated / total <= 0.8
            ? 'A'
            : total && accumulated / total <= 0.95
              ? 'B'
              : 'C'),
      };
    });
  }, [data]);
  const options = (field: 'category' | 'brand') => [
    'TODAS',
    ...new Set(ranked.map((item) => item[field]).filter(Boolean)),
  ];
  const filtered = ranked.filter((item) => {
    const normalize = (value: string) =>
      value
        .toLocaleLowerCase('pt-BR')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    const tokens = normalize(query).split(/\s+/).filter(Boolean);
    const haystack = normalize(
      `${item.id} ${item.ean} ${item.supplierCode} ${item.factoryCode} ${item.description} ${item.category} ${item.subbrand} ${item.brand}`,
    );
    const matches = tokens.every((token) => haystack.includes(token));
    const statusOk =
      status === 'TODOS' ||
      (status === 'COM ESTOQUE' && item.available > 0) ||
      (status === 'RUPTURA' && item.available <= 0) ||
      (status === 'EM TRÂNSITO' && item.inTransit > 0);
    return (
      matches &&
      statusOk &&
      (curve === 'TODAS' || item.curve === curve) &&
      (category === 'TODAS' || item.category === category) &&
      (brand === 'TODAS' || item.brand === brand)
    );
  });
  const stockCost = ranked.reduce((s, i) => s + i.available * i.cost, 0);
  const saleValue = ranked.reduce((s, i) => s + i.available * i.priceWithSt, 0);
  const transitValue = ranked.reduce((s, i) => s + i.transitValue, 0);
  const ruptures = ranked.filter((i) => i.available <= 0 && i.sales > 0).length;
  const weightedTurn = ranked.reduce((s, i) => s + i.turnover, 0);
  const coverage = weightedTurn
    ? ranked.reduce((s, i) => s + i.available, 0) / weightedTurn
    : 0;
  const projectedCost = stockCost + transitValue;
  const currentShare = projectedCost ? (stockCost / projectedCost) * 100 : 0;
  const transitShare = projectedCost ? (transitValue / projectedCost) * 100 : 0;
  const grossPotential = saleValue - stockCost;
  const marginPotential = saleValue ? (grossPotential / saleValue) * 100 : 0;
  const reservedUnits = ranked.reduce((s, i) => s + i.reserved, 0);
  const availableSkus = ranked.filter((i) => i.available > 0).length;
  const categories = [...new Set(ranked.map((i) => i.category))]
    .map((name) => {
      const list = ranked.filter((i) => i.category === name);
      return {
        name,
        value: list.reduce((s, i) => s + i.available * i.cost, 0),
        sales: list.reduce((s, i) => s + i.sales, 0),
        ruptures: list.filter((i) => i.available <= 0 && i.sales > 0).length,
        coverage: list.reduce((s, i) => s + i.turnover, 0)
          ? list.reduce((s, i) => s + i.available, 0) /
            list.reduce((s, i) => s + i.turnover, 0)
          : 0,
      };
    })
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
  const compositionCells = buildCompositionCells(categories, stockCost);
  const hasFilters =
    status !== 'TODOS' ||
    curve !== 'TODAS' ||
    category !== 'TODAS' ||
    brand !== 'TODAS';
  return (
    <section className={styles.page} aria-label="Gestão de estoque">
      {usingDemo && (
        <div className={styles.preview}>
          {loadState === 'carregando'
            ? 'CARREGANDO DADOS DOS MOTORES… (VALORES ABAIXO SÃO DEMONSTRATIVOS)'
            : loadState.startsWith('erro')
              ? `NÃO FOI POSSÍVEL LER OS MOTORES (${loadState.slice(6)}) · VALORES DEMONSTRATIVOS`
              : 'MOTOR PRODUTOS SEM DADOS · VALORES DEMONSTRATIVOS'}
        </div>
      )}
      {view === 'RESUMO' && (
        <>
          <div className={styles.hero}>
            <article className={styles.primaryMetric}>
              <header>
                <WalletCards />
                <span>POSIÇÃO DO ESTOQUE</span>
              </header>
              <div className={styles.metricBody}>
                <div
                  className={styles.stockRing}
                  style={
                    { '--current': `${currentShare * 3.6}deg` } as CSSProperties
                  }
                >
                  <div>
                    <strong>{currentShare.toFixed(0)}%</strong>
                    <span>DISPONÍVEL</span>
                  </div>
                </div>
                <div className={styles.metricValue}>
                  <small>CUSTO ATUAL</small>
                  <strong>{compact(stockCost)}</strong>
                  <span>Projetado em {compact(projectedCost)}</span>
                </div>
              </div>
              <footer>
                <div>
                  <span>EM TRÂNSITO</span>
                  <strong>{compact(transitValue)}</strong>
                </div>
                <b>{transitShare.toFixed(0)}% da posição</b>
              </footer>
            </article>
            <article className={styles.primaryMetric}>
              <header>
                <Boxes />
                <span>POTENCIAL DE VENDA</span>
              </header>
              <div className={styles.metricBody}>
                <div
                  className={styles.stockRing}
                  style={
                    {
                      '--current': `${Math.min(marginPotential, 100) * 3.6}deg`,
                    } as CSSProperties
                  }
                >
                  <div>
                    <strong>{marginPotential.toFixed(1)}%</strong>
                    <span>MARGEM</span>
                  </div>
                </div>
                <div className={styles.metricValue}>
                  <small>ESTOQUE À VENDA</small>
                  <strong>{compact(saleValue)}</strong>
                  <span>{compact(grossPotential)} de margem bruta</span>
                </div>
              </div>
              <footer>
                <div>
                  <span>SKUS PRECIFICADOS</span>
                  <strong>
                    {ranked.filter((i) => i.priceWithSt > 0).length}
                  </strong>
                </div>
                <b>Base comercial</b>
              </footer>
            </article>
            <article className={styles.primaryMetric}>
              <header>
                <PackageCheck />
                <span>COBERTURA MÉDIA</span>
              </header>
              <div className={styles.coverageBody}>
                <div>
                  <small>POSIÇÃO ATUAL</small>
                  <strong>
                    {coverage.toFixed(0)} <em>dias</em>
                  </strong>
                  <span>Disponível em relação ao giro</span>
                </div>
                <div className={styles.coverageScale}>
                  <i style={{ left: `${Math.min(coverage / 60, 1) * 100}%` }} />
                  <span>0</span>
                  <span>30</span>
                  <span>60+</span>
                </div>
              </div>
              <footer>
                <div>
                  <span>FAIXA SAUDÁVEL</span>
                  <strong>25–35 dias</strong>
                </div>
                <b
                  className={coverage < 25 || coverage > 35 ? styles.alert : ''}
                >
                  {coverage < 25
                    ? 'Atenção ao abastecimento'
                    : coverage > 35
                      ? 'Capital elevado'
                      : 'Estoque saudável'}
                </b>
              </footer>
            </article>
          </div>
          <div className={styles.secondaryMetrics}>
            <MiniMetric
              icon={<AlertTriangle />}
              label="RUPTURAS"
              value={String(ruptures)}
              detail="com venda e sem saldo"
              critical
            />
            <MiniMetric
              icon={<Boxes />}
              label="SKUS DISPONÍVEIS"
              value={String(availableSkus)}
              detail={`${ranked.length} itens monitorados`}
            />
            <MiniMetric
              icon={<PackageCheck />}
              label="RESERVADO"
              value={number.format(reservedUnits)}
              detail="unidades comprometidas"
            />
            <MiniMetric
              icon={<Truck />}
              label="A RECEBER"
              value={compact(transitValue)}
              detail={`${ranked.filter((i) => i.inTransit > 0).length} SKUs em trânsito`}
            />
          </div>
          <article className={styles.composition}>
            <header>
              <div>
                <h1>Composição do estoque</h1>
                <span>Valor a custo, cobertura e rupturas por categoria</span>
              </div>
              <strong>{compact(stockCost)}</strong>
            </header>
            <div className={styles.compositionVisual}>
              <div
                className={styles.waffle}
                aria-label="Cada bloco representa um por cento do estoque"
              >
                {compositionCells.map((categoryIndex, cellIndex) => (
                  <i
                    key={cellIndex}
                    className={styles[`waffleTone${categoryIndex + 1}`]}
                  />
                ))}
              </div>
              <div className={styles.compositionLegend}>
                {categories.map((item, index) => {
                  const share = stockCost ? (item.value / stockCost) * 100 : 0;
                  return (
                    <div key={item.name}>
                      <i className={styles[`waffleTone${index + 1}`]} />
                      <div>
                        <span>{item.name}</span>
                        <strong>{share.toFixed(1)}%</strong>
                        <small>
                          {compact(item.value)} · {item.coverage.toFixed(0)}{' '}
                          dias
                        </small>
                      </div>
                      <em className={item.ruptures ? styles.risk : ''}>
                        {item.ruptures
                          ? `${item.ruptures} rupturas`
                          : 'Sem ruptura'}
                      </em>
                    </div>
                  );
                })}
              </div>
            </div>
          </article>
          <StockBalance categories={categories} total={stockCost} />
        </>
      )}
      {view === 'PRODUTOS' && (
        <>
          <div className={styles.toolbar}>
            <label>
              <Search />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nome, código, EAN, fornecedor, marca ou categoria"
              />
            </label>
            <div className={styles.filters}>
              <Filter
                label="SITUAÇÃO"
                value={status}
                options={['TODOS', 'COM ESTOQUE', 'RUPTURA', 'EM TRÂNSITO']}
                onChange={setStatus}
              />
              <Filter
                label="CURVA"
                value={curve}
                options={['TODAS', 'A', 'B', 'C']}
                onChange={setCurve}
              />
              <Filter
                label="CATEGORIA"
                value={category}
                options={options('category')}
                onChange={setCategory}
              />
              <Filter
                label="MARCA"
                value={brand}
                options={options('brand')}
                onChange={setBrand}
              />
              {hasFilters && (
                <button
                  onClick={() => {
                    setStatus('TODOS');
                    setCurve('TODAS');
                    setCategory('TODAS');
                    setBrand('TODAS');
                  }}
                >
                  LIMPAR
                </button>
              )}
            </div>
          </div>
          <article className={styles.panel}>
            <header>
              <div>
                <h2>Posição por produto</h2>
                <span>{filtered.length} produtos na seleção</span>
              </div>
              <strong>
                {compact(
                  filtered.reduce(
                    (s, i) =>
                      s +
                      i.available *
                        (valueMode === 'CUSTO' ? i.costWithSt : i.priceWithSt),
                    0,
                  ),
                )}
              </strong>
              <div className={styles.valueToggle}>
                <button
                  className={valueMode === 'CUSTO' ? styles.selectedMode : ''}
                  onClick={() => setValueMode('CUSTO')}
                >
                  CUSTO
                </button>
                <button
                  className={valueMode === 'VENDA' ? styles.selectedMode : ''}
                  onClick={() => setValueMode('VENDA')}
                >
                  VENDA
                </button>
              </div>
            </header>
            <div className={styles.tableWrap}>
              <table>
                <thead>
                  <tr>
                    <th>PRODUTO</th>
                    <th>CURVA</th>
                    <th>DISPONÍVEL</th>
                    <th>RESERVADO</th>
                    <th>ENTRADA</th>
                    <th>PREÇO S/ ST</th>
                    <th>PREÇO C/ ST</th>
                    <th>VALOR EM ESTOQUE</th>
                    <th>COBERTURA / GIRO</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <ProductRows
                      key={item.id}
                      item={item}
                      open={expanded === item.id}
                      valueMode={valueMode}
                      focusLabel={
                        focusItems.includes(item.id)
                          ? (focusLabels[item.id] ?? 'A CLASSIFICAR')
                          : undefined
                      }
                      onToggle={() =>
                        setExpanded(expanded === item.id ? null : item.id)
                      }
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </>
      )}
      {view === 'FOCO' && (
        <FocusWorkspace
          items={ranked}
          selectedIds={focusItems}
          labels={focusLabels}
          onAssign={(id, label) => {
            setFocusItems((current) =>
              current.includes(id) ? current : [...current, id],
            );
            setFocusLabels((current) => ({ ...current, [id]: label }));
          }}
          onRemove={(id) =>
            setFocusItems((current) => current.filter((item) => item !== id))
          }
          onGoProducts={() => void navigate('/estoque/produtos')}
        />
      )}
      {view === 'NOTAS' && <NotesWorkspace rows={purchases} items={ranked} />}
    </section>
  );
}
function MiniMetric({
  icon,
  label,
  value,
  detail,
  critical = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
  critical?: boolean;
}) {
  return (
    <article
      className={`${styles.miniMetric} ${critical ? styles.critical : ''}`}
    >
      <div>
        {icon}
        <span>{label}</span>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}
function Filter({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  const selected = value !== 'TODOS' && value !== 'TODAS';
  return (
    <label className={`${styles.filter} ${selected ? styles.selected : ''}`}>
      <span>{label}</span>
      <select
        aria-label={`Filtrar por ${label.toLocaleLowerCase('pt-BR')}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}
function ProductRows({
  item,
  open,
  onToggle,
  valueMode,
  onRemove,
  focusLabel,
}: {
  item: StockItem;
  open: boolean;
  onToggle: () => void;
  valueMode: 'CUSTO' | 'VENDA';
  onRemove?: () => void;
  focusLabel?: string;
}) {
  const risk =
    item.available <= 0
      ? 'RUPTURA'
      : item.coverage < 15
        ? 'BAIXA'
        : item.coverage > 60
          ? 'ALTA'
          : 'SAUDÁVEL';
  return (
    <>
      <tr className={open ? styles.open : ''} onClick={onToggle}>
        <td>
          <strong>{item.description}</strong>
          <small>
            {item.id} · {item.ean || 'EAN NÃO INFORMADO'} ·{' '}
            {item.subbrand || item.category}
          </small>
          {focusLabel && (
            <span
              className={`${styles.itemFocusTag} ${focusGroupClass(focusLabel)}`}
            >
              <Star /> {focusLabel}
            </span>
          )}
        </td>
        <td>
          <b className={styles.curve}>{item.curve}</b>
        </td>
        <td>
          <Quantity value={item.available} factor={item.boxFactor} />
        </td>
        <td>
          <Quantity value={item.reserved} factor={item.boxFactor} />
        </td>
        <td>
          <Quantity value={item.inTransit} factor={item.boxFactor} />
        </td>
        <td>
          <Price value={item.priceNoSt} factor={item.boxFactor} />
        </td>
        <td>
          <Price value={item.priceWithSt} factor={item.boxFactor} />
        </td>
        <td>
          <strong>
            {money.format(
              item.available *
                (valueMode === 'CUSTO' ? item.costWithSt : item.priceWithSt),
            )}
          </strong>
        </td>
        <td>
          <StockPace
            coverage={item.coverage}
            turnover={item.turnover}
            risk={risk}
          />
        </td>
        <td>
          {onRemove && (
            <button
              className={styles.removeFocus}
              title="Remover dos itens de foco"
              onClick={(event) => {
                event.stopPropagation();
                onRemove();
              }}
            >
              ×
            </button>
          )}
          {open ? <ChevronUp /> : <ChevronDown />}
        </td>
      </tr>
      {open && (
        <tr className={styles.detailRow}>
          <td colSpan={10}>
            <button className={styles.drawerBackdrop} onClick={onToggle} />
            <aside className={styles.productSheet}>
              <button
                className={styles.drawerClose}
                aria-label="Fechar detalhes do produto"
                onClick={onToggle}
              >
                ×
              </button>
              <div className={styles.productSpotlight}>
                <div>
                  <span>VISÃO DO ITEM</span>
                  <strong>{item.description}</strong>
                  <small>
                    {item.brand} · {item.category} · CURVA {item.curve}
                  </small>
                </div>
                <Detail
                  label="DISPONÍVEL"
                  value={`${number.format(item.available)} un. · ${number.format(item.available / item.boxFactor)} cx.`}
                />
                <Detail
                  label="COBERTURA / GIRO"
                  value={`${number.format(item.coverage)} dias · ${number.format(item.turnover)}/dia`}
                />
                <Detail
                  label="MARGEM"
                  value={
                    item.priceNoSt && item.cost
                      ? `${(((item.priceNoSt - item.cost) / item.priceNoSt) * 100).toFixed(1).replace('.', ',')}%`
                      : '—'
                  }
                />
                <Detail
                  label="ESTOQUE À VENDA"
                  value={money.format(item.available * item.priceWithSt)}
                />
              </div>
              <section className={styles.sheetWide}>
                <h3>FLUXO DE ESTOQUE</h3>
                <div className={styles.detail}>
                  <Detail
                    label="RESERVADO"
                    value={`${number.format(item.reserved)} un. · ${number.format(item.reserved / item.boxFactor)} cx.`}
                  />
                  <Detail
                    label="BLOQUEADO"
                    value={`${number.format(item.blocked)} un.`}
                  />
                  <Detail
                    label="EM TRÂNSITO"
                    value={`${number.format(item.inTransit)} un.`}
                  />
                  <Detail
                    label="CARTEIRA"
                    value={money.format(item.transitValue)}
                  />
                  <Detail
                    label="AVARIADO"
                    value={`${number.format(item.damaged)} un.`}
                  />
                  <Detail
                    label="ÚLTIMA ENTRADA"
                    value={
                      item.lastEntry
                        ? `${ddmmyyyy(item.lastEntry.date)} · NF ${item.lastEntry.note || '—'} · ${number.format(item.lastEntry.qty)} un. · ${money.format(item.lastEntry.unitCost)}/un.`
                        : 'Sem entrada registrada'
                    }
                  />
                </div>
              </section>
              <section>
                <h3>PREÇO E RENTABILIDADE</h3>
                <div className={styles.detail}>
                  <Detail
                    label="CUSTO SEM ST"
                    value={money.format(item.costNoSt)}
                  />
                  <Detail
                    label="CUSTO COM ST"
                    value={money.format(item.costWithSt)}
                  />
                  <Detail
                    label="CUSTO FINANCEIRO"
                    value={money.format(item.cost)}
                  />
                  <Detail
                    label="PREÇO SEM ST"
                    value={money.format(item.priceNoSt)}
                  />
                  <Detail
                    label="PREÇO COM ST"
                    value={money.format(item.priceWithSt)}
                  />
                </div>
              </section>
              <section>
                <h3>DESEMPENHO E SORTIMENTO</h3>
                <div className={styles.detail}>
                  <Detail
                    label="VENDA NO MÊS"
                    value={`${number.format(item.sales)} un.`}
                  />
                  <Detail
                    label="MESMO PERÍODO AA"
                    value={`${number.format(item.lastYearSales)} un.`}
                  />
                  <Detail
                    label="CRESCIMENTO"
                    value={
                      item.lastYearSales
                        ? `${((item.sales / item.lastYearSales - 1) * 100).toFixed(1).replace('.', ',')}%`
                        : '—'
                    }
                  />
                  <Detail label="LANÇAMENTO" value={item.launch || '—'} />
                  <Detail
                    label="SORTIMENTO"
                    value={item.assortment || 'NÃO CLASSIFICADO'}
                  />
                  <Detail label="CURVA" value={item.curve} />
                </div>
              </section>
              <section className={styles.sheetWide}>
                <h3>CADASTRO E LOGÍSTICA</h3>
                <div className={styles.detail}>
                  <Detail label="CÓDIGO INTERNO" value={item.id} />
                  <Detail label="EAN" value={item.ean || '—'} />
                  <Detail
                    label="CÓDIGO FORNECEDOR"
                    value={item.supplierCode || '—'}
                  />
                  <Detail
                    label="CÓDIGO FÁBRICA"
                    value={item.factoryCode || '—'}
                  />
                  <Detail
                    label="MARCA / SUBMARCA"
                    value={`${item.brand || '—'} / ${item.subbrand || '—'}`}
                  />
                  <Detail label="CATEGORIA" value={item.category} />
                  <Detail label="EMBALAGEM" value={item.pack || '—'} />
                  <Detail label="GRAMATURA" value={item.weight || '—'} />
                  <Detail label="FATOR CAIXA" value={`${item.boxFactor} un.`} />
                </div>
              </section>
            </aside>
          </td>
        </tr>
      )}
    </>
  );
}
function Quantity({ value, factor }: { value: number; factor: number }) {
  return (
    <div className={styles.metricPair}>
      <span>
        <b>{number.format(value)}</b> <small>UN.</small>
      </span>
      <span>
        <b>{factor ? number.format(value / factor) : '—'}</b> <small>CX.</small>
      </span>
    </div>
  );
}

function Price({ value, factor }: { value: number; factor: number }) {
  return (
    <div className={styles.metricPair}>
      <span>
        <b>{money.format(value)}</b> <small>UN.</small>
      </span>
      <span>
        <b>{money.format(value * factor)}</b> <small>CX.</small>
      </span>
    </div>
  );
}

function StockPace({
  coverage,
  turnover,
  risk,
}: {
  coverage: number;
  turnover: number;
  risk: string;
}) {
  return (
    <div className={styles.stockPace}>
      <span
        className={
          risk === 'SAUDÁVEL'
            ? styles.ok
            : risk === 'ALTA'
              ? styles.high
              : styles.warn
        }
      >
        {number.format(coverage)} DIAS · {risk}
      </span>
      <small>GIRO {number.format(turnover)} / DIA</small>
    </div>
  );
}
function StockBalance({
  categories,
  total,
}: {
  categories: Array<{ name: string; value: number; sales: number }>;
  total: number;
}) {
  const totalSales = categories.reduce((sum, item) => sum + item.sales, 0);
  return (
    <article className={styles.balancePanel}>
      <header>
        <div>
          <h2>ESTOQUE × PLANEJAMENTO DE VENDA</h2>
          <span>
            Participação atual comparada ao peso comercial de cada categoria
          </span>
        </div>
        <b>ALINHAMENTO POR LINHA</b>
      </header>
      <div className={styles.balanceRows}>
        {categories.map((item) => {
          const actual = total ? (item.value / total) * 100 : 0;
          const plan = totalSales ? (item.sales / totalSales) * 100 : 0;
          const gap = actual - plan;
          return (
            <div key={item.name}>
              <div className={styles.balanceLabel}>
                <strong>{item.name}</strong>
                <span className={Math.abs(gap) > 5 ? styles.risk : ''}>
                  {gap > 5
                    ? 'ESTOQUE ACIMA'
                    : gap < -5
                      ? 'OPORTUNIDADE DE COMPRA'
                      : 'ALINHADO'}
                </span>
              </div>
              <div className={styles.balanceVisual}>
                <div>
                  <b style={{ height: `${Math.max(actual, 2)}%` }} />
                  <strong>{actual.toFixed(1)}%</strong>
                  <span>ESTOQUE</span>
                </div>
                <div>
                  <b style={{ height: `${Math.max(plan, 2)}%` }} />
                  <strong>{plan.toFixed(1)}%</strong>
                  <span>PLANEJADO</span>
                </div>
              </div>
              <div className={styles.balanceMeta}>
                <span>DESVIO</span>
                <b>
                  {gap > 0 ? '+' : ''}
                  {gap.toFixed(1)} pp
                </b>
              </div>
            </div>
          );
        })}
      </div>
    </article>
  );
}

function buildCompositionCells(
  categories: Array<{ value: number }>,
  total: number,
) {
  if (!categories.length || !total) return Array.from({ length: 100 }, () => 0);
  const exact = categories.map((item) => (item.value / total) * 100);
  const counts = exact.map(Math.floor);
  let remaining = 100 - counts.reduce((sum, value) => sum + value, 0);
  exact
    .map((value, index) => ({ index, fraction: value - counts[index]! }))
    .sort((a, b) => b.fraction - a.fraction)
    .forEach(({ index }) => {
      if (remaining > 0) {
        counts[index] = (counts[index] ?? 0) + 1;
        remaining -= 1;
      }
    });
  return counts
    .flatMap((count, index) => Array.from({ length: count }, () => index))
    .slice(0, 100);
}

function FocusWorkspace({
  items,
  selectedIds,
  labels,
  onAssign,
  onRemove,
  onGoProducts,
}: {
  items: StockItem[];
  selectedIds: string[];
  labels: Record<string, string>;
  onAssign: (id: string, label: string) => void;
  onRemove: (id: string) => void;
  onGoProducts: () => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [focusQuery, setFocusQuery] = useState('');
  const normalizedFocusQuery = focusQuery.trim().toLocaleLowerCase('pt-BR');
  const selectedItems = items.filter((item) => selectedIds.includes(item.id));
  const searchResults = normalizedFocusQuery
    ? items
        .filter((item) =>
          `${item.description} ${item.id} ${item.ean} ${item.supplierCode} ${item.brand} ${item.subbrand} ${item.category}`
            .toLocaleLowerCase('pt-BR')
            .includes(normalizedFocusQuery),
        )
        .slice(0, 8)
    : [];
  const groups = ['A CLASSIFICAR', ...FOCUS_LABELS]
    .map((label) => ({
      label,
      items: selectedItems.filter(
        (item) => (labels[item.id] ?? 'A CLASSIFICAR') === label,
      ),
    }))
    .filter((group) => group.items.length);
  return (
    <article className={styles.workspace}>
      <header>
        <div>
          <Star />
          <div>
            <h2>ITENS DE FOCO</h2>
            <span>
              Seleção manual de lançamentos, packs e prioridades comerciais
            </span>
          </div>
        </div>
        <b>{selectedItems.length} ITENS CLASSIFICADOS</b>
      </header>
      <div className={styles.focusFinder}>
        <label className={styles.focusSearch}>
          <Search />
          <input
            value={focusQuery}
            onChange={(event) => setFocusQuery(event.target.value)}
            placeholder="Busque no catálogo e escolha abaixo como o item será destacado"
          />
          <span>{items.length} PRODUTOS</span>
        </label>
        {normalizedFocusQuery && (
          <div className={styles.focusResults}>
            {searchResults.length ? (
              searchResults.map((item) => (
                <div key={item.id}>
                  <div>
                    <strong>{item.description}</strong>
                    <small>
                      {item.id} · {item.ean || 'SEM EAN'} · {item.category}
                    </small>
                  </div>
                  <div className={styles.assignmentTags}>
                    {FOCUS_LABELS.map((label) => (
                      <button
                        key={label}
                        className={focusGroupClass(label)}
                        onClick={() => onAssign(item.id, label)}
                      >
                        {labels[item.id] === label &&
                        selectedIds.includes(item.id)
                          ? '✓ '
                          : ''}
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <span>Nenhum produto encontrado.</span>
            )}
          </div>
        )}
      </div>
      {selectedItems.length === 0 ? (
        <div className={styles.emptyState}>
          <Star />
          <strong>Nenhum item selecionado</strong>
          <span>
            Pesquise um produto acima e clique diretamente na classificação
            desejada.
          </span>
          <button onClick={onGoProducts}>ABRIR PRODUTOS</button>
        </div>
      ) : (
        <div className={styles.focusGroups}>
          {groups.map((group) => (
            <section
              className={`${styles.focusGroup} ${focusGroupClass(group.label)}`}
              key={group.label}
            >
              <header>
                <div>
                  <span>AGRUPAMENTO</span>
                  <h3>{group.label}</h3>
                </div>
                <b>
                  {group.items.length}{' '}
                  {group.items.length === 1 ? 'ITEM' : 'ITENS'}
                </b>
              </header>
              <div className={styles.tableWrap}>
                <table>
                  <thead>
                    <tr>
                      <th>PRODUTO</th>
                      <th>CURVA</th>
                      <th>DISPONÍVEL</th>
                      <th>RESERVADO</th>
                      <th>ENTRADA</th>
                      <th>PREÇO S/ ST</th>
                      <th>PREÇO C/ ST</th>
                      <th>VALOR EM ESTOQUE</th>
                      <th>COBERTURA / GIRO</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((item) => (
                      <ProductRows
                        key={item.id}
                        item={item}
                        open={expanded === item.id}
                        valueMode="VENDA"
                        focusLabel={labels[item.id] ?? 'A CLASSIFICAR'}
                        onRemove={() => onRemove(item.id)}
                        onToggle={() =>
                          setExpanded(expanded === item.id ? null : item.id)
                        }
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </article>
  );
}

function focusGroupClass(label: string) {
  switch (label) {
    case 'LANÇAMENTO':
      return styles.focusLaunch;
    case 'PACK PROMOCIONAL':
      return styles.focusPack;
    case 'PRIORIDADE DE COMPRA':
      return styles.focusPriority;
    case 'RISCO DE RUPTURA':
      return styles.focusRisk;
    default:
      return styles.focusUnclassified;
  }
}

function NotesWorkspace({
  rows,
  items,
}: {
  rows: BaseRow[];
  items: StockItem[];
}) {
  const [noteQuery, setNoteQuery] = useState('');
  const [noteStatus, setNoteStatus] = useState<
    'TODAS' | 'A RECEBER' | 'RECEBIDAS'
  >('A RECEBER');
  const [openNote, setOpenNote] = useState<string | null>(null);
  const [dateOverrides, setDateOverrides] = useState<Record<string, string>>(
    () =>
      JSON.parse(
        localStorage.getItem('red-jacket-note-dates') ?? '{}',
      ) as Record<string, string>,
  );
  useEffect(() => {
    localStorage.setItem(
      'red-jacket-note-dates',
      JSON.stringify(dateOverrides),
    );
  }, [dateOverrides]);
  const normalize = (value: string) =>
    value
      .toLocaleLowerCase('pt-BR')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  const tokens = normalize(noteQuery).split(/\s+/).filter(Boolean);
  const carteiraNotes = new Set(
    rows
      .filter((row) => t(row, 'classe') === 'PEDIDO_COLGATE' && t(row, 'nota'))
      .map((row) => t(row, 'nota')),
  );
  const importedNoteItems = rows
    .filter((row) => {
      const kind = t(row, 'classe');
      if (kind === 'PEDIDO_COLGATE') return true;
      // entradas do ERP que não vieram pela carteira (evita contar a mesma nota duas vezes)
      return (
        kind === 'COMPRA_MERCADORIA' &&
        n(row, 'compoe_compra_recebida') === 1 &&
        !carteiraNotes.has(t(row, 'nota'))
      );
    })
    .map((row, index) => {
      const code = t(row, 'codprod') || t(row, 'ean');
      const product = items.find(
        (item) => item.id === code || item.ean === code,
      );
      const fromPortfolio = t(row, 'classe') === 'PEDIDO_COLGATE';
      const open = t(row, 'situacao') === 'PEDIDO_ABERTO';
      const received = fromPortfolio
        ? !open && n(row, 'nf_na_entrada') === 1
        : true;
      const id = open
        ? `PEDIDO ${t(row, 'pedido_ind') || index + 1}`
        : `NF ${t(row, 'nota') || index + 1}`;
      return {
        id,
        code,
        product:
          product?.description ||
          t(row, 'descricao') ||
          t(row, 'desc_material_ind') ||
          'ITEM NÃO IDENTIFICADO',
        supplier: open
          ? 'CARTEIRA COLGATE · PEDIDO ABERTO'
          : fromPortfolio
            ? 'COLGATE · FATURADA'
            : 'COLGATE · ENTRADA NO ERP',
        qty: n(row, 'qtd_un') || n(row, 'qtd_cx'),
        value: n(row, 'valor_item') || n(row, 'valor_nota'),
        expected: ddmmyyyy(
          open ? t(row, 'dt_pedido') : t(row, 'dt_faturamento_ind'),
        ),
        receivedAt: ddmmyyyy(
          t(row, 'dt_entrada_da_nf') || t(row, 'dt_entrada'),
        ),
        received,
      };
    });
  const demoDefinitions = [
    {
      id: 'NF 458721',
      item: 0,
      supplier: 'COLGATE-PALMOLIVE',
      qty: 480,
      expected: '03/12/2026',
      receivedAt: '',
      received: false,
    },
    {
      id: 'NF 458721',
      item: 1,
      supplier: 'COLGATE-PALMOLIVE',
      qty: 720,
      expected: '03/12/2026',
      receivedAt: '',
      received: false,
    },
    {
      id: 'NF 458966',
      item: 2,
      supplier: 'COLGATE-PALMOLIVE',
      qty: 360,
      expected: '06/12/2026',
      receivedAt: '',
      received: false,
    },
    {
      id: 'NF 458966',
      item: 3,
      supplier: 'COLGATE-PALMOLIVE',
      qty: 240,
      expected: '06/12/2026',
      receivedAt: '',
      received: false,
    },
    {
      id: 'NF 457804',
      item: 4,
      supplier: 'COLGATE-PALMOLIVE',
      qty: 600,
      expected: '',
      receivedAt: '29/11/2026',
      received: true,
    },
    {
      id: 'NF 457521',
      item: 5,
      supplier: 'COLGATE-PALMOLIVE',
      qty: 420,
      expected: '',
      receivedAt: '26/11/2026',
      received: true,
    },
  ];
  const isDemo = importedNoteItems.length === 0;
  const noteItems = isDemo
    ? demoDefinitions.map((definition) => {
        const product = items[definition.item % Math.max(items.length, 1)];
        const unitValue = product?.costWithSt || product?.priceWithSt || 12.5;
        return {
          id: definition.id,
          code: product?.id || `TESTE-${definition.item + 1}`,
          product:
            product?.description ||
            `PRODUTO DEMONSTRATIVO ${definition.item + 1}`,
          supplier: definition.supplier,
          qty: definition.qty,
          value: definition.qty * unitValue,
          expected: definition.expected,
          receivedAt: definition.receivedAt,
          received: definition.received,
        };
      })
    : importedNoteItems;
  const groupedNotes = Array.from(
    noteItems.reduce((groups, item) => {
      const current = groups.get(item.id);
      if (current) {
        current.items.push(item);
        current.qty += item.qty;
        current.value += item.value;
      } else {
        groups.set(item.id, {
          id: item.id,
          supplier: item.supplier,
          expected: dateOverrides[item.id] ?? item.expected,
          receivedAt: item.receivedAt,
          received: item.received,
          qty: item.qty,
          value: item.value,
          items: [item],
        });
      }
      return groups;
    }, new Map<string, { id: string; supplier: string; expected: string; receivedAt: string; received: boolean; qty: number; value: number; items: typeof noteItems }>()),
  ).map(([, note]) => note);
  const notes = groupedNotes.filter((note) => {
    const matchesStatus =
      noteStatus === 'TODAS' ||
      (noteStatus === 'RECEBIDAS' ? note.received : !note.received);
    const searchable = normalize(
      `${note.id} ${note.supplier} ${note.items.map((item) => `${item.code} ${item.product}`).join(' ')}`,
    );
    return matchesStatus && tokens.every((token) => searchable.includes(token));
  });
  const pendingNotes = groupedNotes.filter((note) => !note.received);
  const receivedNotes = groupedNotes.filter((note) => note.received);
  const pendingValue = pendingNotes.reduce((sum, note) => sum + note.value, 0);
  const receivedValue = receivedNotes.reduce(
    (sum, note) => sum + note.value,
    0,
  );
  return (
    <article className={styles.workspace}>
      <header>
        <div>
          <ReceiptText />
          <div>
            <h2>NOTAS E RECEBIMENTOS</h2>
            <span>
              Consulte o que chegou e o que ainda está previsto por qualquer
              identificação do item
            </span>
          </div>
        </div>
        {isDemo && <span className={styles.demoTag}>DADOS DEMONSTRATIVOS</span>}
      </header>
      <div className={styles.noteSummary}>
        <div>
          <FileText />
          <span>TOTAL MONITORADO</span>
          <strong>{groupedNotes.length}</strong>
          <small>{noteItems.length} itens vinculados</small>
        </div>
        <div>
          <Truck />
          <span>NOTAS A RECEBER</span>
          <strong>{pendingNotes.length}</strong>
          <small>em trânsito para a Milênio</small>
        </div>
        <div>
          <WalletCards />
          <span>VALOR A RECEBER</span>
          <strong>{compact(pendingValue)}</strong>
          <small>mercadoria em carteira</small>
        </div>
        <div>
          <CircleCheck />
          <span>RECEBIDAS</span>
          <strong>{receivedNotes.length}</strong>
          <small>{compact(receivedValue)} com entrada confirmada</small>
        </div>
      </div>
      <div className={styles.noteToolbar}>
        <label className={styles.noteSearch}>
          <Search />
          <input
            value={noteQuery}
            onChange={(event) => setNoteQuery(event.target.value)}
            placeholder="Busque uma nota pelo produto, nome, código, EAN ou fornecedor"
          />
        </label>
        <div className={styles.noteTabs}>
          {(['TODAS', 'A RECEBER', 'RECEBIDAS'] as const).map((status) => (
            <button
              key={status}
              className={noteStatus === status ? styles.noteTabActive : ''}
              onClick={() => setNoteStatus(status)}
            >
              {status}
            </button>
          ))}
        </div>
      </div>
      {groupedNotes.length === 0 ? (
        <div className={styles.noteEmpty}>
          <ReceiptText />
          <strong>Aguardando dados de compras da indústria</strong>
          <span>
            Quando o motor for processado, as notas recebidas e previstas serão
            organizadas aqui automaticamente.
          </span>
        </div>
      ) : notes.length === 0 ? (
        <div className={styles.noteEmpty}>
          <Search />
          <strong>Nenhuma nota encontrada</strong>
          <span>Tente outro produto, código, EAN ou fornecedor.</span>
        </div>
      ) : (
        <div className={styles.noteSection}>
          <header>
            <div>
              {noteStatus === 'RECEBIDAS' ? <CircleCheck /> : <Truck />}
              <div>
                <h3>
                  {noteStatus === 'TODAS' ? 'TODAS AS NOTAS' : noteStatus}
                </h3>
                <span>
                  {notes.length}{' '}
                  {notes.length === 1 ? 'nota encontrada' : 'notas encontradas'}
                </span>
              </div>
            </div>
            <small>
              {noteStatus === 'A RECEBER'
                ? 'Ajuste a previsão diretamente na linha da nota'
                : 'Consulte o histórico e os itens recebidos'}
            </small>
          </header>
          <div className={styles.noteList}>
            <div className={styles.noteListHeader}>
              <span>STATUS / NOTA</span>
              <span>FORNECEDOR</span>
              <span>ITENS</span>
              <span>UNIDADES</span>
              <span>VALOR</span>
              <span>PREVISÃO</span>
              <span />
            </div>
            {notes.slice(0, 80).map((note) => (
              <div className={styles.noteEntry} key={note.id}>
                <button
                  className={styles.noteRow}
                  onClick={() =>
                    setOpenNote(openNote === note.id ? null : note.id)
                  }
                >
                  <div>
                    <span
                      className={
                        note.received ? styles.received : styles.pending
                      }
                    >
                      {note.received ? 'RECEBIDA' : 'A RECEBER'}
                    </span>
                    <strong>{note.id}</strong>
                  </div>
                  <strong>{note.supplier}</strong>
                  <span>{note.items.length}</span>
                  <span>{number.format(note.qty)} un.</span>
                  <strong>{money.format(note.value)}</strong>
                  {note.received ? (
                    <small>
                      {note.receivedAt || note.expected || 'Não informada'}
                    </small>
                  ) : (
                    <input
                      className={styles.noteDateInput}
                      value={note.expected}
                      placeholder="DD/MM/AAAA"
                      aria-label={`Previsão de chegada da nota ${note.id}`}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) =>
                        setDateOverrides((current) => ({
                          ...current,
                          [note.id]: event.target.value,
                        }))
                      }
                    />
                  )}
                  {openNote === note.id ? <ChevronUp /> : <ChevronDown />}
                </button>
                {openNote === note.id && (
                  <div className={styles.noteProducts}>
                    {note.items.map((item, index) => (
                      <div key={`${item.code}-${index}`}>
                        <div>
                          <strong>{item.product}</strong>
                          <small>{item.code}</small>
                        </div>
                        <span>{number.format(item.qty)} un.</span>
                        <strong>{money.format(item.value)}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
