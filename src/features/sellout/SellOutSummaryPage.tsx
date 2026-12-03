import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CalendarDays,
  Gift,
  History,
  Receipt,
  RotateCcw,
  Scissors,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';

import type { Linha } from '../data/catalog';
import { nomeMes, somaMeses, type Competencia } from '../data/salesMonth';
import {
  agruparPor,
  ateDia,
  faturadoPorLinha,
  filtrar,
  normCod,
  porDia,
  porLinha,
  ritmo,
  statusMeta,
  totais,
  type Filtro,
} from '../data/selloutCalc';
import { useHistorico, useSellout, type SellOutData } from '../data/useSellout';
import { CompetenciaBar } from './CompetenciaBar';
import styles from './SellOutSummaryPage.module.css';

type Detail = { label: string; value: string };
type KpiView = Detail & { percent: string };
type PrimaryKpi = {
  title: string;
  status: string;
  statusIcon: LucideIcon;
  primaryPercent: number;
  secondaryPercent: number;
  reference: Detail;
  views: KpiView[];
};
type SecondaryKpi = {
  icon: LucideIcon;
  title: string;
  value: string;
  context: string;
  comparison?: { value: string; direction: 'up' | 'down' };
};

type DailyResult = {
  date: string;
  sellOut: number | null;
  billed: number | null;
  positive: number | null;
  billedPositive: number | null;
  variation: number | null;
};

const brlCompact = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 2,
});
const brl = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 2,
});
const formatMoney = (value: number | null, compact = false) =>
  value === null ? '—' : (compact ? brlCompact : brl).format(value);

function sumUntil(
  dailyResults: DailyResult[],
  index: number,
  field: 'sellOut' | 'billed',
) {
  return dailyResults
    .slice(0, index + 1)
    .reduce((total, day) => total + (day[field] ?? 0), 0);
}

function DailyPerformance({
  dailyResults,
  currentDay,
  rangeLabel,
  onSelectDay,
}: {
  dailyResults: DailyResult[];
  currentDay: number;
  rangeLabel: string;
  onSelectDay: (day: number) => void;
}) {
  const [mode, setMode] = useState<'daily' | 'cumulative'>('daily');
  const [chosen, setSelectedIndexState] = useState<number | null>(null);
  const selectedIndex = Math.min(
    chosen ?? Math.max(currentDay - 1, 0),
    Math.max(dailyResults.length - 1, 0),
  );
  const setSelectedIndex = (index: number) => {
    setSelectedIndexState(index);
    onSelectDay(index + 1);
  };
  const chartData = useMemo(
    () =>
      dailyResults.map((day, index) => ({
        ...day,
        plottedSellOut:
          day.sellOut === null
            ? null
            : mode === 'daily'
              ? day.sellOut
              : sumUntil(dailyResults, index, 'sellOut'),
        plottedBilled:
          day.billed === null
            ? null
            : mode === 'daily'
              ? day.billed
              : sumUntil(dailyResults, index, 'billed'),
      })),
    [mode, dailyResults],
  );
  const values = chartData
    .flatMap((day) => [day.plottedSellOut, day.plottedBilled])
    .filter((value): value is number => value !== null);
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const range = Math.max(max - min, 1);
  const width = 800;
  const height = 245;
  const insetX = 24;
  const insetY = 22;
  const x = (index: number) =>
    insetX + (index * (width - insetX * 2)) / Math.max(chartData.length - 1, 1);
  const y = (value: number) =>
    insetY + ((max - value) / range) * (height - insetY * 2);
  const points = (field: 'plottedSellOut' | 'plottedBilled') =>
    chartData
      .map((day, index) => {
        const value = day[field];
        return value === null ? null : `${x(index)},${y(value)}`;
      })
      .filter(Boolean)
      .join(' ');
  const selected = dailyResults[selectedIndex] ?? {
    date: '—',
    sellOut: null,
    billed: null,
    positive: null,
    billedPositive: null,
    variation: null,
  };
  const pending =
    selected.sellOut === null || selected.billed === null
      ? null
      : selected.sellOut - selected.billed;

  return (
    <article className={styles.dailyPanel}>
      <div className={styles.dailyHeader}>
        <div>
          <h2>Desempenho diário</h2>
          <span>{rangeLabel}</span>
        </div>
        <div
          className={styles.chartControls}
          aria-label="Visualização do gráfico"
        >
          <button
            type="button"
            className={mode === 'daily' ? styles.controlActive : undefined}
            onClick={() => setMode('daily')}
          >
            Diário
          </button>
          <button
            type="button"
            className={mode === 'cumulative' ? styles.controlActive : undefined}
            onClick={() => setMode('cumulative')}
          >
            Acumulado
          </button>
        </div>
      </div>
      <div className={styles.dailyBody}>
        <section
          className={styles.chartSection}
          aria-label="Evolução financeira do período"
        >
          <div className={styles.chartLegend}>
            <span>
              <i className={styles.legendSellOut} />
              Sell out
            </span>
            <span>
              <i className={styles.legendBilled} />
              Faturado
            </span>
            <span>
              <i className={styles.legendPending} />A faturar
            </span>
          </div>
          <div className={styles.lineChart}>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label="Sell out e faturamento por dia"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((position) => (
                <line
                  key={position}
                  x1="0"
                  x2={width}
                  y1={insetY + position * (height - insetY * 2)}
                  y2={insetY + position * (height - insetY * 2)}
                  className={styles.gridLine}
                />
              ))}
              <polygon
                points={`${points('plottedBilled')} ${x(Math.max(currentDay - 1, 0))},${height - insetY} ${x(0)},${height - insetY}`}
                className={styles.chartArea}
              />
              <polyline
                points={points('plottedSellOut')}
                className={styles.sellOutLine}
              />
              <polyline
                points={points('plottedBilled')}
                className={styles.billedLine}
              />
              {chartData.map((day, index) => {
                const sellOut = day.plottedSellOut;
                const billed = day.plottedBilled;
                return (
                  <g
                    key={day.date}
                    onMouseEnter={() => setSelectedIndex(index)}
                    onClick={() => setSelectedIndex(index)}
                    className={styles.chartPoint}
                  >
                    <rect
                      x={x(index) - 20}
                      y="0"
                      width="40"
                      height={height}
                      fill="transparent"
                    />
                    {selectedIndex === index && (
                      <line
                        x1={x(index)}
                        x2={x(index)}
                        y1={insetY}
                        y2={height - insetY}
                        className={styles.selectedGuide}
                      />
                    )}
                    {sellOut !== null && (
                      <circle
                        cx={x(index)}
                        cy={y(sellOut)}
                        r={selectedIndex === index ? 5 : 3}
                        className={styles.sellOutPoint}
                      />
                    )}
                    {billed !== null && (
                      <circle
                        cx={x(index)}
                        cy={y(billed)}
                        r={selectedIndex === index ? 5 : 3}
                        className={styles.billedPoint}
                      />
                    )}
                  </g>
                );
              })}
            </svg>
            <div className={styles.chartDates}>
              {dailyResults.map((day, index) => (
                <button
                  type="button"
                  key={day.date}
                  aria-label={`Selecionar ${day.date}`}
                  className={
                    selectedIndex === index ? styles.dateActive : undefined
                  }
                  onMouseEnter={() => setSelectedIndex(index)}
                  onClick={() => setSelectedIndex(index)}
                >
                  {[0, 4, 9, 14, 19, 24, 29].includes(index)
                    ? day.date.slice(0, 2)
                    : ''}
                </button>
              ))}
            </div>
          </div>
          <div className={styles.selectedSummary}>
            <div>
              <span>Sell out</span>
              <strong>{formatMoney(selected.sellOut)}</strong>
            </div>
            <div>
              <span>Faturado</span>
              <strong>{formatMoney(selected.billed)}</strong>
            </div>
            <div>
              <span>A faturar</span>
              <strong
                className={
                  pending !== null && pending > 0
                    ? styles.pendingValue
                    : undefined
                }
              >
                {formatMoney(pending)}
              </strong>
            </div>
            <div>
              <span>Positivados</span>
              <strong>{selected.positive ?? '—'}</strong>
            </div>
          </div>
        </section>
        <section
          className={styles.dailyTableSection}
          aria-label="Resultados por dia"
        >
          <div className={styles.tableHeading}>
            <div>
              <h3>Movimento por dia</h3>
              <span>Selecione para investigar</span>
            </div>
            <strong>{selected.date}</strong>
          </div>
          <div className={styles.tableScroll}>
            <table className={styles.dailyTable}>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Sell out</th>
                  <th>Faturado</th>
                  <th>A faturar</th>
                  <th>Pos.</th>
                  <th>P. fat.</th>
                  <th>Var.</th>
                </tr>
              </thead>
              <tbody>
                {dailyResults.map((day, index) => {
                  const dayPending =
                    day.sellOut === null || day.billed === null
                      ? null
                      : day.sellOut - day.billed;
                  return (
                    <tr
                      key={day.date}
                      className={`${selectedIndex === index ? styles.selectedRow : ''} ${day.sellOut === null ? styles.futureRow : ''}`}
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => setSelectedIndex(index)}
                    >
                      <td>{day.date}</td>
                      <td>{formatMoney(day.sellOut, true)}</td>
                      <td>{formatMoney(day.billed, true)}</td>
                      <td
                        className={
                          dayPending !== null && dayPending > 0
                            ? styles.pendingCell
                            : undefined
                        }
                      >
                        {formatMoney(dayPending, true)}
                      </td>
                      <td>{day.positive ?? '—'}</td>
                      <td>{day.billedPositive ?? '—'}</td>
                      <td
                        className={
                          day.variation !== null && day.variation < 0
                            ? styles.negativeCell
                            : day.variation !== null
                              ? styles.positiveCell
                              : undefined
                        }
                      >
                        {day.variation === null
                          ? '—'
                          : `${day.variation > 0 ? '+' : ''}${day.variation.toFixed(1).replace('.', ',')}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </article>
  );
}
type ProductLine = {
  name: string;
  revenue: string;
  share: number;
  positive: number;
  growth: number | null;
  margin: string;
  trend: number[];
};

function ProductLinePerformance({
  productLines,
  total,
  subtitle,
}: {
  productLines: ProductLine[];
  total: string;
  subtitle: string;
}) {
  return (
    <article className={styles.portfolioPanel}>
      <div className={styles.portfolioHeader}>
        <div>
          <h2>Desempenho por linha</h2>
          <span>{subtitle}</span>
        </div>
        <div className={styles.portfolioTotal}>
          <span>Total das linhas</span>
          <strong>{total}</strong>
        </div>
      </div>
      <div
        className={styles.compositionRail}
        aria-label="Participação das linhas no faturamento"
      >
        {productLines.map((line, index) => (
          <span
            key={line.name}
            style={{ width: `${line.share}%` }}
            className={styles[`railTone${(index % 6) + 1}`]}
          />
        ))}
      </div>
      <div className={styles.portfolioLegend}>
        {productLines.map((line, index) => (
          <span key={line.name}>
            <i className={styles[`railTone${(index % 6) + 1}`]} />
            {line.name}{' '}
            <strong>{line.share.toFixed(1).replace('.', ',')}%</strong>
          </span>
        ))}
      </div>
      <div className={styles.lineCards}>
        {productLines.map((line, index) => {
          const trend = line.trend.length > 1 ? line.trend : [0, 0];
          const min = Math.min(...trend);
          const max = Math.max(...trend);
          const range = Math.max(max - min, 1);
          const sparkPoints = trend
            .map(
              (value, pointIndex) =>
                `${(pointIndex * 120) / (trend.length - 1)},${36 - ((value - min) / range) * 28}`,
            )
            .join(' ');
          const growth = line.growth ?? 0;
          const GrowthIcon = growth >= 0 ? TrendingUp : TrendingDown;
          return (
            <section className={styles.lineCard} key={line.name}>
              <div className={styles.lineCardTop}>
                <span>0{index + 1}</span>
                <h3>{line.name}</h3>
                <span
                  className={
                    growth >= 0 ? styles.growthPositive : styles.growthNegative
                  }
                  title="Contra o mesmo mês do ano anterior"
                >
                  <GrowthIcon size={13} />
                  {line.growth === null
                    ? '—'
                    : `${growth > 0 ? '+' : ''}${growth.toFixed(1).replace('.', ',')}%`}
                </span>
              </div>
              <div className={styles.lineValue}>
                <strong>{line.revenue}</strong>
                <span>faturado · vs. mesmo mês do ano anterior</span>
              </div>
              <svg
                className={styles.sparkline}
                viewBox="0 0 120 42"
                preserveAspectRatio="none"
                aria-label={`Tendência de ${line.name}`}
              >
                <polyline points={sparkPoints} />
                <circle
                  cx="120"
                  cy={sparkPoints.split(' ').at(-1)?.split(',')[1]}
                  r="2.7"
                />
              </svg>
              <div className={styles.lineMetrics}>
                <div>
                  <span>Positivados</span>
                  <strong>{line.positive}</strong>
                </div>
                <div>
                  <span>Margem</span>
                  <strong>{line.margin}</strong>
                </div>
              </div>
              <div
                className={styles.targetTrack}
                aria-label={`${line.share.toFixed(1)}% do faturado`}
              >
                <span style={{ width: `${Math.min(line.share, 100)}%` }} />
              </div>
            </section>
          );
        })}
      </div>
    </article>
  );
}

function PrimaryCard({ kpi, cycle }: { kpi: PrimaryKpi; cycle: number }) {
  const [frozenView, setFrozenView] = useState<number | null>(null);
  const activeView = frozenView ?? cycle;
  const view = kpi.views[activeView] ?? kpi.views[0]!;
  const StatusIcon = kpi.statusIcon;

  return (
    <article className={styles.primaryCard}>
      <h2>{kpi.title}</h2>
      <div
        className={styles.rotatingMetric}
        onMouseEnter={() => setFrozenView(cycle)}
        onMouseLeave={() => setFrozenView(null)}
      >
        <div className={styles.metricValue} aria-live="polite">
          <strong>{view.value}</strong>
          <span>{view.label}</span>
        </div>
        <div className={styles.donutWrap}>
          <svg
            className={styles.donut}
            viewBox="0 0 120 120"
            aria-hidden="true"
          >
            <circle
              className={styles.donutTrack}
              cx="60"
              cy="60"
              r="48"
              pathLength="100"
            />
            <circle
              className={`${styles.donutSegment} ${styles.donutPrimary}`}
              cx="60"
              cy="60"
              r="48"
              pathLength="100"
              strokeDasharray={`${Math.max(kpi.primaryPercent - 0.8, 0)} ${100 - Math.max(kpi.primaryPercent - 0.8, 0)}`}
            />
            <circle
              className={`${styles.donutSegment} ${styles.donutSecondary}`}
              cx="60"
              cy="60"
              r="48"
              pathLength="100"
              strokeDasharray={`${kpi.secondaryPercent} ${100 - kpi.secondaryPercent}`}
              strokeDashoffset={-(kpi.primaryPercent + 0.8)}
            />
          </svg>
          <div className={styles.donutValue}>
            <strong>{view.percent}</strong>
            <span>{view.label}</span>
          </div>
        </div>
        <div className={styles.viewDots} aria-label="Alternância do indicador">
          {kpi.views.map((item, index) => (
            <button
              type="button"
              key={item.label}
              className={index === activeView ? styles.activeDot : undefined}
              aria-label={`Mostrar ${item.label.toLowerCase()}`}
              onClick={() => setFrozenView(index)}
            />
          ))}
        </div>
      </div>
      <div className={styles.primaryFooter}>
        <div>
          <span>{kpi.reference.label}</span>
          <strong>{kpi.reference.value}</strong>
        </div>
        <span className={styles.kpiStatus}>
          <StatusIcon size={12} strokeWidth={1.8} />
          {kpi.status}
        </span>
      </div>
    </article>
  );
}

function SecondaryCard({ kpi }: { kpi: SecondaryKpi }) {
  const TrendIcon =
    kpi.comparison?.direction === 'down' ? TrendingDown : TrendingUp;
  const Icon = kpi.icon;
  return (
    <article className={styles.secondaryCard}>
      <Icon className={styles.secondaryIcon} />
      <h2>{kpi.title}</h2>
      <strong>{kpi.value}</strong>
      <div className={styles.secondaryMeta}>
        <span>{kpi.context}</span>
        {kpi.comparison && (
          <small>
            <TrendIcon size={13} strokeWidth={1.8} />
            {kpi.comparison.value}
          </small>
        )}
      </div>
    </article>
  );
}

const pct = (part: number, whole: number) =>
  whole > 0 ? (part / whole) * 100 : 0;
const pctLabel = (value: number) =>
  `${value.toFixed(value >= 10 || value === 0 ? 0 : 1).replace('.', ',')}%`;
const intFmt = new Intl.NumberFormat('pt-BR');
const ddmm = (comp: Competencia, dia: number) =>
  `${String(dia).padStart(2, '0')}/${String(comp.mes).padStart(2, '0')}`;
const statusIcon = (status: string) =>
  status === 'NO RITMO' ? Activity : TriangleAlert;
const statusText = (status: string) =>
  status === 'SEM META'
    ? 'Sem meta'
    : status.charAt(0) + status.slice(1).toLowerCase();

function buildPrimary(data: SellOutData, f: Filtro): PrimaryKpi[] {
  const { atual, comp } = data;
  if (!atual || !comp) return [];
  const linhas = filtrar(atual.linhas, f);
  const t = totais(
    linhas,
    filtrar(atual.pedidos, f),
    data.catalogo ?? undefined,
  );
  const sellers = data.vendedores.filter(
    (v) =>
      v.active &&
      (!f.equipe ||
        data.equipes.find((e) => e.id === v.teamId)?.supervisorCode ===
          f.equipe),
  );
  const metaFin = sellers.reduce((s, v) => s + (v.financialTarget || 0), 0);
  const metaPos = sellers.reduce((s, v) => s + (v.positivityTarget || 0), 0);
  const carteira = data.clientes.filter(
    (c) => String(c.em_carteira_colgate ?? '') === 'SIM',
  ).length;
  const fracao = ritmo(comp, data.ultimoDia).fracao;
  const sFin = statusMeta(t.realizado, metaFin || null, fracao);
  const sPos = statusMeta(t.positivados, metaPos || null, fracao);
  const baseFin = metaFin || t.realizado;
  const basePos = metaPos || carteira || t.positivados + t.aPositivar;
  const margem = t.margem === null ? null : t.margem * 100;
  return [
    {
      title: 'Sell out',
      status: statusText(sFin),
      statusIcon: statusIcon(sFin),
      primaryPercent: Math.min(pct(t.faturado, baseFin), 100),
      secondaryPercent: Math.min(
        pct(t.aFaturar, baseFin),
        Math.max(100 - pct(t.faturado, baseFin), 0),
      ),
      reference: {
        label: 'Meta',
        value: metaFin ? formatMoney(metaFin, true) : 'não cadastrada',
      },
      views: [
        {
          label: 'Faturado',
          value: formatMoney(t.faturado, true),
          percent: pctLabel(pct(t.faturado, baseFin)),
        },
        {
          label: 'A faturar',
          value: formatMoney(t.aFaturar, true),
          percent: pctLabel(pct(t.aFaturar, baseFin)),
        },
        {
          label: 'Realizado',
          value: formatMoney(t.realizado, true),
          percent: pctLabel(pct(t.realizado, baseFin)),
        },
      ],
    },
    {
      title: 'Positivação',
      status: statusText(sPos),
      statusIcon: statusIcon(sPos),
      primaryPercent: Math.min(pct(t.positivados, basePos), 100),
      secondaryPercent: Math.min(
        pct(t.aPositivar, basePos),
        Math.max(100 - pct(t.positivados, basePos), 0),
      ),
      reference: {
        label: metaPos ? 'Meta' : 'Carteira',
        value: `${intFmt.format(metaPos || carteira)} clientes`,
      },
      views: [
        {
          label: 'Positivados',
          value: `${intFmt.format(t.positivados)} clientes`,
          percent: pctLabel(pct(t.positivados, basePos)),
        },
        {
          label: 'A positivar',
          value: `${intFmt.format(t.aPositivar)} clientes`,
          percent: pctLabel(pct(t.aPositivar, basePos)),
        },
        {
          label: 'Carteira Colgate',
          value: `${intFmt.format(carteira)} clientes`,
          percent: pctLabel(pct(t.positivados, carteira)),
        },
      ],
    },
    {
      title: 'Margem',
      status: margem === null ? 'Sem custo' : 'Bruta',
      statusIcon: margem === null ? TriangleAlert : Activity,
      primaryPercent: Math.max(Math.min(margem ?? 0, 100), 0),
      secondaryPercent: 0,
      reference: {
        label: 'Venda com custo',
        value: pctLabel(t.coberturaCusto * 100),
      },
      views: [
        {
          label: 'Margem atual',
          value: margem === null ? '—' : pctLabel(margem),
          percent: margem === null ? '—' : pctLabel(margem),
        },
        {
          label: 'Lucro bruto',
          value: formatMoney(t.lucroBruto, true),
          percent: margem === null ? '—' : pctLabel(margem),
        },
        {
          label: 'Ticket médio',
          value:
            t.ticketMedio === null ? '—' : formatMoney(t.ticketMedio, true),
          percent: `${intFmt.format(t.pedidos)} ped.`,
        },
      ],
    },
  ];
}

function variation(current: number, previous: number) {
  if (!previous) return undefined;
  const v = (current / previous - 1) * 100;
  return {
    value: `${v > 0 ? '+' : ''}${v.toFixed(1).replace('.', ',')}%`,
    direction: v >= 0 ? ('up' as const) : ('down' as const),
  };
}
function ppDiff(current: number, previous: number) {
  const v = current - previous;
  return {
    value: `${v > 0 ? '+' : ''}${v.toFixed(1).replace('.', ',')} pp`,
    direction: v >= 0 ? ('up' as const) : ('down' as const),
  };
}

function buildSecondary(data: SellOutData, f: Filtro): SecondaryKpi[] {
  const { atual, anterior, anoAnterior, comp } = data;
  if (!atual || !comp) return [];
  const dia = data.ultimoDia;
  const t = totais(filtrar(atual.linhas, f), filtrar(atual.pedidos, f));
  const tAnt = anterior
    ? totais(filtrar(anterior.linhas, f), filtrar(anterior.pedidos, f))
    : null;
  const tAntDia = anterior
    ? totais(
        ateDia(filtrar(anterior.linhas, f), dia),
        ateDia(filtrar(anterior.pedidos, f), dia),
      )
    : null;
  const tAA = anoAnterior
    ? totais(
        ateDia(filtrar(anoAnterior.linhas, f), dia),
        ateDia(filtrar(anoAnterior.pedidos, f), dia),
      )
    : null;
  const cortes = data.cortes.filter(
    (c) => Number(c.ano_corte) === comp.ano && Number(c.mes_corte) === comp.mes,
  );
  const valorCortes = cortes.reduce(
    (s, c) => s + (Number(c.valor_corte) || 0),
    0,
  );
  const devPct = pct(Math.abs(t.devolucoes), t.faturado);
  const devPctAnt = tAntDia
    ? pct(Math.abs(tAntDia.devolucoes), tAntDia.faturado)
    : null;
  const bonPct = pct(t.bonificacoes, t.faturado);
  const bonPctAnt = tAntDia
    ? pct(tAntDia.bonificacoes, tAntDia.faturado)
    : null;
  return [
    {
      icon: RotateCcw,
      title: 'Devoluções',
      value: formatMoney(Math.abs(t.devolucoes), true),
      context: `${pctLabel(devPct)} do faturado`,
      comparison: devPctAnt === null ? undefined : ppDiff(devPct, devPctAnt),
    },
    {
      icon: Scissors,
      title: 'Cortes',
      value: intFmt.format(cortes.length),
      context: `Itens cortados · ${formatMoney(valorCortes, true)}`,
    },
    {
      icon: Gift,
      title: 'Bonificações',
      value: formatMoney(t.bonificacoes, true),
      context: `${pctLabel(bonPct)} do faturado`,
      comparison: bonPctAnt === null ? undefined : ppDiff(bonPct, bonPctAnt),
    },
    {
      icon: Receipt,
      title: 'Ticket médio',
      value: t.ticketMedio === null ? '—' : formatMoney(t.ticketMedio, true),
      context: `${intFmt.format(t.pedidos)} pedidos faturados`,
      comparison:
        t.ticketMedio !== null && tAntDia?.ticketMedio
          ? variation(t.ticketMedio, tAntDia.ticketMedio)
          : undefined,
    },
    {
      icon: CalendarDays,
      title: 'Mês anterior',
      value: tAnt ? formatMoney(tAnt.faturado, true) : '—',
      context: `Até o dia ${dia}: ${tAntDia ? formatMoney(tAntDia.faturado, true) : '—'}`,
      comparison: tAntDia ? variation(t.faturado, tAntDia.faturado) : undefined,
    },
    {
      icon: History,
      title: 'Ano anterior',
      value: tAA ? formatMoney(tAA.faturado, true) : '—',
      context: `${nomeMes(somaMeses(comp, -12))} até o dia ${dia}`,
      comparison: tAA ? variation(t.faturado, tAA.faturado) : undefined,
    },
  ];
}

function DayDetail({
  data,
  filter,
  day,
}: {
  data: SellOutData;
  filter: Filtro;
  day: number;
}) {
  const { atual, comp } = data;
  const rows = useMemo(() => {
    if (!atual) return [];
    const nomes = new Map(
      data.clientes.map((c) => [
        String(c.cnpj_cpf ?? ''),
        String(c.fantasia ?? c.nome ?? ''),
      ]),
    );
    const vend = new Map(
      data.vendedores.map((v) => [normCod(v.newSellerCode), v.name]),
    );
    const g = agruparPor(
      filtrar(atual.linhas, filter).filter((l) => l.dia === day),
      (l) => `${l.cnpj}|${normCod(l.vend)}`,
    );
    return [...g.entries()]
      .map(([key, a]) => {
        const [cnpj = '', cod = ''] = key.split('|');
        return {
          key,
          client: nomes.get(cnpj) || cnpj || 'Sem cliente',
          seller: vend.get(cod) || (cod ? `Cód. ${cod}` : '—'),
          ...a,
        };
      })
      .filter((r) => r.faturado || r.aFaturar || r.devolucoes)
      .sort((a, b) => b.faturado + b.aFaturar - (a.faturado + a.aFaturar));
  }, [atual, data.clientes, data.vendedores, filter, day]);
  if (!atual || !comp) return null;
  return (
    <article className={styles.dailyPanel}>
      <div className={styles.dailyHeader}>
        <div>
          <h2>Detalhe do dia</h2>
          <span>
            {ddmm(comp, day)} · {intFmt.format(rows.length)} clientes com
            movimento
          </span>
        </div>
      </div>
      <div className={styles.tableScroll}>
        <table className={styles.dailyTable}>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Vendedor</th>
              <th>Faturado</th>
              <th>A faturar</th>
              <th>Devolução</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr className={styles.futureRow}>
                <td colSpan={5}>Sem movimento neste dia</td>
              </tr>
            )}
            {rows.slice(0, 200).map((r) => (
              <tr key={r.key}>
                <td>{r.client}</td>
                <td>{r.seller}</td>
                <td>{formatMoney(r.faturado, true)}</td>
                <td className={r.aFaturar > 0 ? styles.pendingCell : undefined}>
                  {formatMoney(r.aFaturar, true)}
                </td>
                <td
                  className={r.devolucoes < 0 ? styles.negativeCell : undefined}
                >
                  {formatMoney(r.devolucoes, true)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

export function SellOutSummaryPage() {
  const [cycle, setCycle] = useState(0);
  const [team, setTeam] = useState('');
  const [day, setDay] = useState<number | null>(null);
  useEffect(() => {
    const timer = window.setInterval(
      () => setCycle((current) => (current + 1) % 3),
      5000,
    );
    return () => window.clearInterval(timer);
  }, []);
  const data = useSellout();
  const filter = useMemo<Filtro>(() => (team ? { equipe: team } : {}), [team]);
  const { atual, comp, catalogo } = data;
  const primaryKpis = useMemo(() => buildPrimary(data, filter), [data, filter]);
  const secondaryKpis = useMemo(
    () => buildSecondary(data, filter),
    [data, filter],
  );
  const dailyResults = useMemo<DailyResult[]>(() => {
    if (!atual || !comp) return [];
    return porDia(
      comp,
      filtrar(atual.linhas, filter),
      data.ultimoDia,
      data.anterior ? filtrar(data.anterior.linhas, filter) : undefined,
    ).map((d) => ({
      date: ddmm(comp, d.dia),
      sellOut: d.sellOut,
      billed: d.faturado,
      positive: d.positivados,
      billedPositive: d.positivadosFat,
      variation: d.variacao,
    }));
  }, [atual, comp, data.anterior, data.ultimoDia, filter]);
  const history = useHistorico(comp, 8);
  const lines = useMemo(() => {
    if (!atual || !catalogo || !comp) return { items: [], total: 0 };
    const linhas = filtrar(atual.linhas, filter);
    const base = porLinha(linhas, catalogo);
    const aa = data.anoAnterior
      ? faturadoPorLinha(
          ateDia(filtrar(data.anoAnterior.linhas, filter), data.ultimoDia),
          catalogo,
        )
      : null;
    const trend = history.map((m) =>
      m ? faturadoPorLinha(filtrar(m.linhas, filter), catalogo) : null,
    );
    return {
      total: base.reduce((s, l) => s + l.faturado, 0),
      items: base.map<ProductLine>((l) => {
        const before = aa?.get(l.linha) ?? 0;
        return {
          name: l.linha,
          revenue: formatMoney(l.faturado, true),
          share: l.share,
          positive: l.positivados,
          growth: before ? (l.faturado / before - 1) * 100 : null,
          margin: l.margem === null ? '—' : pctLabel(l.margem * 100),
          trend: trend
            .filter((x): x is Map<Linha, number> => x !== null)
            .map((x) => x.get(l.linha) ?? 0),
        };
      }),
    };
  }, [
    atual,
    catalogo,
    comp,
    data.anoAnterior,
    data.ultimoDia,
    filter,
    history,
  ]);
  const loadedHistory = history.filter(Boolean).length;
  const teams = data.equipes.filter((e) => e.active);

  return (
    <section className={styles.page} aria-label="Resumo de sell out">
      <CompetenciaBar
        data={data}
        extra={
          teams.length > 0 && (
            <label className={styles.teamFilter}>
              <span>EQUIPE</span>
              <select
                value={team}
                onChange={(event) => setTeam(event.target.value)}
              >
                <option value="">TODAS</option>
                {teams.map((e) => (
                  <option key={e.id} value={e.supervisorCode}>
                    {e.supervisorCode} · {e.supervisorName}
                  </option>
                ))}
              </select>
            </label>
          )
        }
      />
      {data.estado === 'pronto' && (
        <>
          <div className={styles.primaryGrid}>
            {primaryKpis.map((kpi) => (
              <PrimaryCard kpi={kpi} cycle={cycle} key={kpi.title} />
            ))}
          </div>
          <div className={styles.secondaryGrid}>
            {secondaryKpis.map((kpi) => (
              <SecondaryCard kpi={kpi} key={kpi.title} />
            ))}
          </div>
          <DailyPerformance
            dailyResults={dailyResults}
            currentDay={data.ultimoDia}
            rangeLabel={
              comp
                ? `${ddmm(comp, 1)} — ${ddmm(comp, dailyResults.length)}`
                : ''
            }
            onSelectDay={setDay}
          />
          <DayDetail data={data} filter={filter} day={day ?? data.ultimoDia} />
          <ProductLinePerformance
            productLines={lines.items}
            total={formatMoney(lines.total, true)}
            subtitle={
              loadedHistory < history.length
                ? `Faturado, crescimento e margem · carregando tendência (${loadedHistory}/${history.length} meses)`
                : 'Faturado, crescimento e margem · tendência de 8 meses'
            }
          />
        </>
      )}
    </section>
  );
}
