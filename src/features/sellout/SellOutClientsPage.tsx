import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Search,
  Target,
  TrendingUp,
  UsersRound,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import type { BaseRow } from '../../engines/core/types';
import {
  agruparPor,
  ateDia,
  isAFat,
  isFat,
  normCod,
  type Agregado,
} from '../data/selloutCalc';
import { useSellout, type SellOutData } from '../data/useSellout';
import { CompetenciaBar } from './CompetenciaBar';
import styles from './SellOutClientsPage.module.css';

type ClientResult = {
  id: string;
  name: string;
  city: string;
  seller: string;
  profile: string;
  range: string;
  network: string;
  billed: number;
  pipeline: number;
  returns: number;
  previous: number;
  lastPurchase: string;
  movements: { date: string; type: string; product: string; value: number }[];
};

const money = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 2,
});
const shortMoney = (value: number) =>
  value >= 1_000_000
    ? `R$ ${(value / 1_000_000).toFixed(2).replace('.', ',')} mi`
    : value >= 1_000
      ? `R$ ${(value / 1_000).toFixed(2).replace('.', ',')} mil`
      : money.format(value);
const text = (row: BaseRow | undefined, key: string) => {
  const v = row?.[key];
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
};

function buildResults(data: SellOutData): ClientResult[] {
  const { atual, anterior, comp, catalogo } = data;
  if (!atual || !comp) return [];
  const clientMap = new Map<string, BaseRow>();
  data.clientes.forEach((row) => {
    const id = text(row, 'cnpj_cpf');
    if (id) clientMap.set(id, row);
  });
  const sellerNames = new Map(
    data.vendedores.map((v) => [normCod(v.newSellerCode), v.name]),
  );
  const before = anterior
    ? agruparPor(ateDia(anterior.linhas, data.ultimoDia), (l) => l.cnpj)
    : new Map<string, Agregado>();
  const grouped = new Map<
    string,
    ClientResult & { sellerTotals: Map<string, number> }
  >();
  const mm = String(comp.mes).padStart(2, '0');
  for (const l of atual.linhas) {
    if (!l.cnpj) continue;
    const client = clientMap.get(l.cnpj);
    const current = grouped.get(l.cnpj) ?? {
      id: l.cnpj,
      name:
        text(client, 'fantasia') || text(client, 'nome') || `Cliente ${l.cnpj}`,
      city: text(client, 'cidade'),
      seller: '—',
      profile: text(client, 'perfil'),
      range: text(client, 'faixa'),
      network: text(client, 'rede'),
      billed: 0,
      pipeline: 0,
      returns: 0,
      previous: before.get(l.cnpj)?.faturado ?? 0,
      lastPurchase: '',
      movements: [],
      sellerTotals: new Map<string, number>(),
    };
    const kind = isFat(l)
      ? 'FATURADO'
      : isAFat(l)
        ? 'A FATURAR'
        : l.classe === 'DEVOLUCAO'
          ? 'DEVOLUÇÃO'
          : l.classe === 'BONIFICACAO'
            ? 'BONIFICAÇÃO'
            : l.classe;
    if (kind === 'FATURADO') current.billed += l.valor;
    else if (kind === 'A FATURAR') current.pipeline += l.valor;
    else if (kind === 'DEVOLUÇÃO') current.returns += Math.abs(l.valor);
    if (l.classe === 'VENDA') {
      const day = `${String(l.dia).padStart(2, '0')}/${mm}`;
      if (
        !current.lastPurchase ||
        l.dia > Number(current.lastPurchase.slice(0, 2))
      )
        current.lastPurchase = day;
      const code = normCod(l.vend);
      current.sellerTotals.set(
        code,
        (current.sellerTotals.get(code) ?? 0) + l.valor,
      );
    }
    current.movements.push({
      date: `${String(l.dia).padStart(2, '0')}/${mm}`,
      type: kind,
      product:
        catalogo?.porChave.get(l.produto)?.descricao ||
        l.produto.replace(/^COD:/, 'Cód. '),
      value: l.valor,
    });
    grouped.set(l.cnpj, current);
  }
  return [...grouped.values()]
    .filter((client) => client.billed > 0 || client.pipeline > 0)
    .map(({ sellerTotals, ...client }) => {
      const main = [...sellerTotals.entries()].sort((a, b) => b[1] - a[1])[0];
      return {
        ...client,
        seller: main
          ? sellerNames.get(main[0]) || (main[0] ? `Cód. ${main[0]}` : '—')
          : '—',
        movements: client.movements.sort((a, b) =>
          b.date.localeCompare(a.date),
        ),
      };
    })
    .sort((a, b) => b.billed - a.billed);
}

/** Clientes da carteira Colgate sem venda faturada na competência. */
function buildToActivate(
  data: SellOutData,
  positive: ClientResult[],
): ClientResult[] {
  const { anterior, atual } = data;
  if (!atual) return [];
  const done = new Set(positive.map((client) => client.id));
  const before = anterior
    ? agruparPor(anterior.linhas, (l) => l.cnpj)
    : new Map<string, Agregado>();
  const sellerNames = new Map(
    data.vendedores.map((v) => [normCod(v.newSellerCode), v.name]),
  );
  return data.clientes
    .filter(
      (row) =>
        text(row, 'em_carteira_colgate') === 'SIM' &&
        !done.has(text(row, 'cnpj_cpf')),
    )
    .map((row) => {
      const id = text(row, 'cnpj_cpf');
      const days = text(row, 'dias_sem_comprar');
      const sellerCode = normCod(text(row, 'cod_rca_1203'));
      return {
        id,
        name: text(row, 'fantasia') || text(row, 'nome') || `Cliente ${id}`,
        city: text(row, 'cidade'),
        seller:
          text(row, 'vendedor_nome') ||
          sellerNames.get(sellerCode) ||
          (sellerCode ? `Cód. ${sellerCode}` : '—'),
        profile: text(row, 'perfil'),
        range: text(row, 'faixa'),
        network: text(row, 'rede'),
        billed: 0,
        pipeline: 0,
        returns: 0,
        previous: before.get(id)?.faturado ?? 0,
        lastPurchase: days ? `${days} dias` : 'sem compra',
        movements: [],
      };
    })
    .sort((a, b) => b.previous - a.previous);
}

export function SellOutClientsPage() {
  const [mode, setMode] = useState<'positive' | 'toActivate'>('positive');
  const [query, setQuery] = useState('');
  const [profile, setProfile] = useState('TODOS');
  const [range, setRange] = useState('TODAS');
  const [network, setNetwork] = useState('TODAS');
  const [city, setCity] = useState('TODAS');
  const [seller, setSeller] = useState('TODOS');
  const [riskOnly, setRiskOnly] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const sellout = useSellout();
  const positiveList = useMemo(() => buildResults(sellout), [sellout]);
  const toActivate = useMemo(
    () => buildToActivate(sellout, positiveList),
    [sellout, positiveList],
  );
  const data = mode === 'positive' ? positiveList : toActivate;
  const portfolio = sellout.clientes.filter(
    (c) => text(c, 'em_carteira_colgate') === 'SIM',
  ).length;
  const profiles = [
    'TODOS',
    ...new Set(data.map((client) => client.profile).filter(Boolean)),
  ];
  const ranges = [
    'TODAS',
    ...new Set(data.map((client) => client.range).filter(Boolean)),
  ];
  const networks = [
    'TODAS',
    ...new Set(data.map((client) => client.network).filter(Boolean)),
  ];
  const cities = [
    'TODAS',
    ...new Set(data.map((client) => client.city).filter(Boolean)),
  ];
  const sellers = [
    'TODOS',
    ...new Set(data.map((client) => client.seller).filter(Boolean)),
  ];
  const hasFilters =
    profile !== 'TODOS' ||
    range !== 'TODAS' ||
    network !== 'TODAS' ||
    city !== 'TODAS' ||
    seller !== 'TODOS' ||
    riskOnly;
  const filtered = useMemo(
    () =>
      data.filter((client) => {
        const q = query.toLocaleLowerCase('pt-BR');
        const matches =
          !q ||
          `${client.name} ${client.id} ${client.city} ${client.seller}`
            .toLocaleLowerCase('pt-BR')
            .includes(q);
        const variation = client.previous
          ? client.billed / client.previous - 1
          : 0;
        return (
          matches &&
          (profile === 'TODOS' || client.profile === profile) &&
          (range === 'TODAS' || client.range === range) &&
          (network === 'TODAS' || client.network === network) &&
          (city === 'TODAS' || client.city === city) &&
          (seller === 'TODOS' || client.seller === seller) &&
          (!riskOnly || variation < -0.1)
        );
      }),
    [city, data, network, profile, query, range, riskOnly, seller],
  );
  const billed = positiveList.reduce((sum, client) => sum + client.billed, 0);
  const pipeline = positiveList.reduce(
    (sum, client) => sum + client.pipeline,
    0,
  );
  const atRisk = positiveList.filter(
    (client) => client.previous && client.billed / client.previous - 1 < -0.1,
  );
  const topShare = billed
    ? (positiveList
        .slice(0, Math.max(1, Math.ceil(positiveList.length * 0.2)))
        .reduce((sum, client) => sum + client.billed, 0) /
        billed) *
      100
    : 0;

  return (
    <section className={styles.page} aria-label="Sell out por clientes">
      <CompetenciaBar data={sellout} />
      <div className={styles.summary}>
        <Summary
          icon={<UsersRound />}
          label="CLIENTES POSITIVADOS"
          value={String(positiveList.length)}
          detail={
            portfolio
              ? `${toActivate.length} da carteira Colgate a positivar`
              : 'carteira Colgate não processada'
          }
        />
        <Summary
          icon={<TrendingUp />}
          label="FATURAMENTO"
          value={shortMoney(billed)}
          detail={`${shortMoney(pipeline)} em carteira`}
        />
        <Summary
          icon={<CircleAlert />}
          label="CLIENTES EM RISCO"
          value={String(atRisk.length)}
          detail="queda acima de 10% contra o mês anterior"
          critical
        />
        <Summary
          icon={<Target />}
          label="CONCENTRAÇÃO"
          value={`${topShare.toFixed(1).replace('.', ',')}%`}
          detail="nos 20% maiores clientes"
        />
      </div>

      <div className={styles.toolbar}>
        <label>
          <Search />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar cliente, código, cidade ou vendedor"
          />
        </label>
        <div className={styles.filters}>
          <FilterSelect
            label="FAIXA"
            value={range}
            options={ranges}
            onChange={setRange}
          />
          <FilterSelect
            label="PERFIL"
            value={profile}
            options={profiles}
            onChange={setProfile}
          />
          <FilterSelect
            label="REDE"
            value={network}
            options={networks}
            onChange={setNetwork}
          />
          <FilterSelect
            label="CIDADE"
            value={city}
            options={cities}
            onChange={setCity}
          />
          <FilterSelect
            label="VENDEDOR"
            value={seller}
            options={sellers}
            onChange={setSeller}
          />
          <button
            className={riskOnly ? styles.riskActive : ''}
            onClick={() => setRiskOnly((value) => !value)}
          >
            EM RISCO
          </button>
          {hasFilters && (
            <button
              className={styles.clear}
              onClick={() => {
                setProfile('TODOS');
                setRange('TODAS');
                setNetwork('TODAS');
                setCity('TODAS');
                setSeller('TODOS');
                setRiskOnly(false);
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
            <h1>
              {mode === 'positive' ? 'Carteira positivada' : 'A positivar'}
            </h1>
            <span>
              {filtered.length} clientes na seleção
              {mode === 'toActivate' &&
                ' · carteira Colgate sem venda faturada na competência'}
            </span>
          </div>
          <div className={styles.modeSwitch}>
            <button
              type="button"
              className={mode === 'positive' ? styles.modeActive : undefined}
              onClick={() => setMode('positive')}
            >
              POSITIVADOS ({positiveList.length})
            </button>
            <button
              type="button"
              className={mode === 'toActivate' ? styles.modeActive : undefined}
              onClick={() => setMode('toActivate')}
            >
              A POSITIVAR ({toActivate.length})
            </button>
          </div>
          <strong
            title={
              mode === 'positive'
                ? 'Faturado da seleção'
                : 'Faturado destes clientes no mês anterior'
            }
          >
            {shortMoney(
              filtered.reduce(
                (sum, client) =>
                  sum + (mode === 'positive' ? client.billed : client.previous),
                0,
              ),
            )}
          </strong>
        </header>
        <div className={styles.tableWrap}>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>CLIENTE</th>
                <th>CIDADE</th>
                <th>VENDEDOR</th>
                <th>FATURADO</th>
                <th>A FATURAR</th>
                <th>VARIAÇÃO</th>
                <th>ÚLTIMA COMPRA</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((client, index) => {
                const change = client.previous
                  ? (client.billed / client.previous - 1) * 100
                  : 0;
                const isOpen = expanded === client.id;
                return (
                  <ClientRows
                    key={client.id}
                    client={client}
                    index={index}
                    change={change}
                    open={isOpen}
                    onToggle={() => setExpanded(isOpen ? null : client.id)}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  const empty = value === 'TODOS' || value === 'TODAS';
  return (
    <label
      className={`${styles.filterSelect} ${!empty ? styles.selectedFilter : ''}`}
    >
      <span>{label}</span>
      <select
        aria-label={`Filtrar por ${label.toLocaleLowerCase('pt-BR')}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function Summary({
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
      className={`${styles.summaryCard} ${critical ? styles.critical : ''}`}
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

function ClientRows({
  client,
  index,
  change,
  open,
  onToggle,
}: {
  client: ClientResult;
  index: number;
  change: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr className={open ? styles.openRow : ''} onClick={onToggle}>
        <td className={styles.rank}>{String(index + 1).padStart(2, '0')}</td>
        <td>
          <strong>{client.name}</strong>
          <small>
            {client.id} · {client.profile || 'SEM PERFIL'} · FAIXA{' '}
            {client.range || '—'}
          </small>
        </td>
        <td>{client.city || '—'}</td>
        <td>{client.seller}</td>
        <td>
          <strong>{money.format(client.billed)}</strong>
        </td>
        <td>{client.pipeline ? money.format(client.pipeline) : '—'}</td>
        <td
          className={change >= 0 ? styles.up : styles.down}
          title="Faturado contra o mesmo período do mês anterior"
        >
          {client.previous ? (
            <>
              {change >= 0 ? <ArrowUpRight /> : <ArrowDownRight />}
              {Math.abs(change).toFixed(1).replace('.', ',')}%
            </>
          ) : (
            'NOVO'
          )}
        </td>
        <td>{client.lastPurchase || '—'}</td>
        <td>{open ? <ChevronUp /> : <ChevronDown />}</td>
      </tr>
      {open && (
        <tr className={styles.detailRow}>
          <td colSpan={9}>
            <div className={styles.detail}>
              <header>
                <span>MOVIMENTO NA COMPETÊNCIA · {client.name}</span>
                <strong>{client.movements.length} MOVIMENTAÇÕES</strong>
              </header>
              <div className={styles.movements}>
                {client.movements
                  .slice(0, 30)
                  .map((movement, movementIndex) => (
                    <div key={`${movement.date}-${movementIndex}`}>
                      <span>{movement.date}</span>
                      <b
                        className={
                          movement.type === 'FATURADO'
                            ? styles.billed
                            : movement.type === 'DEVOLUÇÃO'
                              ? styles.returned
                              : styles.pending
                        }
                        title={movement.type}
                      >
                        {movement.type}
                      </b>
                      <span>{movement.product}</span>
                      <strong>{money.format(movement.value)}</strong>
                    </div>
                  ))}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
