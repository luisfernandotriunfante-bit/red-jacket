import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Gauge,
  Medal,
  Target,
  UsersRound,
} from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import type { CommercialSeller, CommercialTeam } from '../settings/teamStorage';
import {
  agruparPor,
  ateDia,
  type Agregado,
  normCod,
  ritmo,
  totais,
} from '../data/selloutCalc';
import { useSellout } from '../data/useSellout';
import { CompetenciaBar } from './CompetenciaBar';
import styles from './SellOutManagementPage.module.css';

type SellerResult = CommercialSeller & {
  billed: number;
  pipeline: number;
  positive: number;
  previous: number;
};

const money = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 2,
});

/** Situação contra a meta proporcional aos dias úteis já passados no mês. */
function statusFor(percent: number, pace: number, hasTarget = true) {
  if (!hasTarget) return { label: 'SEM META', tone: styles.attention };
  const ratio = percent / Math.max(pace * 100, 1);
  if (ratio >= 0.95) return { label: 'NO RITMO', tone: styles.good };
  if (ratio >= 0.8) return { label: 'ATENÇÃO', tone: styles.attention };
  return { label: 'CRÍTICO', tone: styles.critical };
}

function Ring({ value }: { value: number }) {
  const safe = Math.min(value, 100);
  return (
    <div
      className={styles.ring}
      style={{ '--value': `${safe * 3.6}deg` } as CSSProperties}
    >
      <div>
        <strong>{Math.round(value)}%</strong>
        <span>ATINGIDO</span>
      </div>
    </div>
  );
}

const NO_TEAM: CommercialTeam = {
  id: '__sem_equipe__',
  supervisorCode: '—',
  supervisorName: 'Sem cadastro em Equipes',
  supervisorCpf: '',
  contractType: 'CLT',
  region: 'Códigos que vieram nos relatórios',
  active: true,
  createdAt: '',
};

export function SellOutManagementPage() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [view, setView] = useState<'teams' | 'ranking'>('teams');
  const data = useSellout();
  const { atual, anterior, comp } = data;
  const pace = comp ? ritmo(comp, data.ultimoDia).fracao || 1 : 1;

  const results = useMemo<SellerResult[]>(() => {
    if (!atual) return [];
    const key = (l: { vend: string }) => normCod(l.vend);
    const now = agruparPor(atual.linhas, key);
    const before = anterior
      ? agruparPor(ateDia(anterior.linhas, data.ultimoDia), key)
      : new Map<string, Agregado>();
    const known = new Set<string>();
    const list: SellerResult[] = data.vendedores
      .filter(
        (seller) => seller.active || now.has(normCod(seller.newSellerCode)),
      )
      .map((seller) => {
        const code = normCod(seller.newSellerCode);
        known.add(code);
        const a = now.get(code);
        return {
          ...seller,
          billed: a?.faturado ?? 0,
          pipeline: a?.aFaturar ?? 0,
          positive: a?.positivados ?? 0,
          previous: before.get(code)?.faturado ?? 0,
        };
      });
    for (const [code, a] of now) {
      if (known.has(code) || (!a.faturado && !a.aFaturar)) continue;
      list.push({
        id: `cod-${code}`,
        teamId: NO_TEAM.id,
        name: code ? `Código ${code}` : 'Sem vendedor',
        cpf: '',
        oldRcaCode: '',
        newSellerCode: code,
        contractType: 'CLT',
        region: '',
        financialTarget: 0,
        positivityTarget: 0,
        active: false,
        createdAt: '',
        billed: a.faturado,
        pipeline: a.aFaturar,
        positive: a.positivados,
        previous: before.get(code)?.faturado ?? 0,
      });
    }
    return list;
  }, [atual, anterior, data.ultimoDia, data.vendedores]);

  const visibleTeams = useMemo(() => {
    const active = data.equipes.filter(
      (team) =>
        team.active || results.some((seller) => seller.teamId === team.id),
    );
    return results.some((seller) => seller.teamId === NO_TEAM.id)
      ? [...active, NO_TEAM]
      : active;
  }, [data.equipes, results]);
  const grouped = useMemo(
    () =>
      visibleTeams.map((team) => {
        const members = results
          .filter((seller) => seller.teamId === team.id)
          .sort((a, b) => b.billed - a.billed);
        const target = members.reduce(
          (sum, seller) => sum + seller.financialTarget,
          0,
        );
        const billed = members.reduce((sum, seller) => sum + seller.billed, 0);
        const pipeline = members.reduce(
          (sum, seller) => sum + seller.pipeline,
          0,
        );
        const positivityTarget = members.reduce(
          (sum, seller) => sum + seller.positivityTarget,
          0,
        );
        const positive = members.reduce(
          (sum, seller) => sum + seller.positive,
          0,
        );
        return {
          team,
          members,
          target,
          billed,
          pipeline,
          positivityTarget,
          positive,
          percent: target ? (billed / target) * 100 : 0,
        };
      }),
    [results, visibleTeams],
  );
  const totals = grouped.reduce(
    (acc, team) => ({
      target: acc.target + team.target,
      billed: acc.billed + team.billed,
      pipeline: acc.pipeline + team.pipeline,
      positive: acc.positive + team.positive,
      positivityTarget: acc.positivityTarget + team.positivityTarget,
    }),
    { target: 0, billed: 0, pipeline: 0, positive: 0, positivityTarget: 0 },
  );
  // positivação da filial conta cada cliente uma vez (um cliente pode comprar de dois vendedores)
  const branchPositive = atual ? totais(atual.linhas, []).positivados : 0;
  const companyPct = totals.target ? (totals.billed / totals.target) * 100 : 0;
  const positivityPct = totals.positivityTarget
    ? (branchPositive / totals.positivityTarget) * 100
    : 0;
  const withTarget = grouped.filter((team) => team.target > 0);
  const onPace = withTarget.filter(
    (team) => statusFor(team.percent, pace).label === 'NO RITMO',
  ).length;
  const ranking = [...results]
    .filter((seller) => seller.billed || seller.financialTarget)
    .sort((a, b) =>
      a.financialTarget && b.financialTarget
        ? b.billed / b.financialTarget - a.billed / a.financialTarget
        : b.billed - a.billed,
    );

  return (
    <section className={styles.page} aria-label="Visão gerencial de sell out">
      <CompetenciaBar data={data} />
      {data.estado === 'pronto' && (
        <>
          <div className={styles.heroGrid}>
            <article className={styles.heroCard}>
              <header>
                <span>RESULTADO DA FILIAL</span>
                <Gauge />
              </header>
              <div className={styles.heroBody}>
                <Ring value={companyPct} />
                <div className={styles.heroNumbers}>
                  <span>
                    FATURADO<strong>{money.format(totals.billed)}</strong>
                  </span>
                  <span>
                    A FATURAR<strong>{money.format(totals.pipeline)}</strong>
                  </span>
                </div>
              </div>
              <footer>
                <span>
                  Meta <strong>{money.format(totals.target)}</strong>
                </span>
                <b
                  className={
                    statusFor(companyPct, pace, totals.target > 0).tone
                  }
                >
                  {statusFor(companyPct, pace, totals.target > 0).label}
                </b>
              </footer>
            </article>
            <article className={styles.heroCard}>
              <header>
                <span>RITMO DAS EQUIPES</span>
                <UsersRound />
              </header>
              <div className={styles.centerMetric}>
                <strong>
                  {onPace}
                  <small>/{withTarget.length}</small>
                </strong>
                <span>EQUIPES NO RITMO</span>
              </div>
              <div className={styles.teamDots}>
                {grouped.map((team) => (
                  <i
                    key={team.team.id}
                    className={
                      statusFor(team.percent, pace, team.target > 0).tone
                    }
                    title={`${team.team.supervisorName}: ${Math.round(team.percent)}%`}
                  />
                ))}
              </div>
              <footer>
                <span>
                  Projeção{' '}
                  <strong>
                    {money.format(totals.billed + totals.pipeline)}
                  </strong>
                </span>
                <b className={styles.good}>ACOMPANHAR</b>
              </footer>
            </article>
            <article className={styles.heroCard}>
              <header>
                <span>POSITIVAÇÃO</span>
                <Target />
              </header>
              <div className={styles.heroBody}>
                <Ring value={positivityPct} />
                <div className={styles.heroNumbers}>
                  <span>
                    POSITIVADOS<strong>{branchPositive}</strong>
                  </span>
                  <span>
                    A POSITIVAR
                    <strong>
                      {Math.max(totals.positivityTarget - branchPositive, 0)}
                    </strong>
                  </span>
                </div>
              </div>
              <footer>
                <span>
                  Meta <strong>{totals.positivityTarget} clientes</strong>
                </span>
                <b
                  className={
                    statusFor(positivityPct, pace, totals.positivityTarget > 0)
                      .tone
                  }
                >
                  {
                    statusFor(positivityPct, pace, totals.positivityTarget > 0)
                      .label
                  }
                </b>
              </footer>
            </article>
          </div>

          <div className={styles.viewBar}>
            <div>
              <h1>Desempenho comercial</h1>
              <span>Competência atual · equipes e vendedores</span>
            </div>
            <div className={styles.switcher}>
              <button
                className={view === 'teams' ? styles.active : ''}
                onClick={() => setView('teams')}
              >
                EQUIPES
              </button>
              <button
                className={view === 'ranking' ? styles.active : ''}
                onClick={() => setView('ranking')}
              >
                RANKING
              </button>
            </div>
          </div>

          {view === 'teams' ? (
            <div className={styles.teamList}>
              {grouped.map((item) => {
                const status = statusFor(item.percent, pace, item.target > 0);
                const isOpen = expanded === item.team.id;
                return (
                  <article className={styles.teamCard} key={item.team.id}>
                    <button
                      className={styles.teamHeader}
                      onClick={() => setExpanded(isOpen ? null : item.team.id)}
                      aria-expanded={isOpen}
                    >
                      <span className={styles.teamCode}>
                        EQUIPE {item.team.supervisorCode}
                      </span>
                      <span className={styles.teamName}>
                        <strong>{item.team.supervisorName}</strong>
                        <small>
                          {item.team.region} · {item.members.length} vendedores
                        </small>
                      </span>
                      <span className={styles.teamMetric}>
                        <small>FATURADO</small>
                        <strong>{money.format(item.billed)}</strong>
                      </span>
                      <span className={styles.teamMetric}>
                        <small>META</small>
                        <strong>{money.format(item.target)}</strong>
                      </span>
                      <span className={styles.teamProgress}>
                        <i>
                          <em
                            style={{ width: `${Math.min(item.percent, 100)}%` }}
                          />
                        </i>
                        <strong>{Math.round(item.percent)}%</strong>
                      </span>
                      <b className={status.tone}>{status.label}</b>
                      {isOpen ? <ChevronUp /> : <ChevronDown />}
                    </button>
                    {isOpen && <SellerTable sellers={item.members} />}
                  </article>
                );
              })}
            </div>
          ) : (
            <SellerTable sellers={ranking} ranking />
          )}
        </>
      )}
    </section>
  );
}

function SellerTable({
  sellers,
  ranking = false,
}: {
  sellers: SellerResult[];
  ranking?: boolean;
}) {
  return (
    <div className={`${styles.tableWrap} ${ranking ? styles.ranking : ''}`}>
      <table>
        <thead>
          <tr>
            {ranking && <th>#</th>}
            <th>VENDEDOR</th>
            <th>REGIÃO</th>
            <th>FATURADO</th>
            <th>A FATURAR</th>
            <th>META</th>
            <th>ATINGIMENTO</th>
            <th>POSITIVAÇÃO</th>
            <th>VS. MÊS ANTERIOR</th>
          </tr>
        </thead>
        <tbody>
          {sellers.map((seller, index) => {
            const pct = seller.financialTarget
              ? (seller.billed / seller.financialTarget) * 100
              : 0;
            const change = seller.previous
              ? (seller.billed / seller.previous - 1) * 100
              : 0;
            return (
              <tr key={seller.id}>
                {ranking && (
                  <td className={styles.position}>
                    {index < 3 ? <Medal size={14} /> : index + 1}
                  </td>
                )}
                <td>
                  <strong>{seller.name}</strong>
                  <small>CÓD. {seller.newSellerCode}</small>
                </td>
                <td>{seller.region || '—'}</td>
                <td>
                  <strong>{money.format(seller.billed)}</strong>
                </td>
                <td>{money.format(seller.pipeline)}</td>
                <td>
                  {seller.financialTarget
                    ? money.format(seller.financialTarget)
                    : '—'}
                </td>
                <td>
                  <span className={styles.inlineProgress}>
                    <i>
                      <em style={{ width: `${Math.min(pct, 100)}%` }} />
                    </i>
                    <b>{Math.round(pct)}%</b>
                  </span>
                </td>
                <td>
                  {seller.positive}
                  {seller.positivityTarget
                    ? ` / ${seller.positivityTarget}`
                    : ''}
                </td>
                <td
                  className={change >= 0 ? styles.up : styles.down}
                  title="Faturado contra o mesmo período do mês anterior"
                >
                  {seller.previous ? (
                    <>
                      {change >= 0 ? <ArrowUpRight /> : <ArrowDownRight />}
                      {Math.abs(change).toFixed(1).replace('.', ',')}%
                    </>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
