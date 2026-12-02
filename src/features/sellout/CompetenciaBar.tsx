import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { compKey, diasNoMes, nomeMes, somaMeses } from '../data/salesMonth';
import { escolherCompetencia, type SellOutData } from '../data/useSellout';
import styles from './CompetenciaBar.module.css';

/** Seletor de competência e situação da leitura, igual em todas as sub-abas. */
export function CompetenciaBar({
  data,
  extra,
}: {
  data: SellOutData;
  extra?: ReactNode;
}) {
  const { comp, ultima, estado, ultimoDia } = data;
  const naUltima = !comp || !ultima || compKey(comp) === compKey(ultima);
  const mensagem =
    estado === 'carregando'
      ? 'Carregando dados dos motores…'
      : estado === 'erro'
        ? `Não foi possível ler os dados: ${data.erro ?? ''}`
        : estado === 'vazio'
          ? 'Sem movimentações processadas ainda'
          : comp
            ? `Movimento até ${String(ultimoDia).padStart(2, '0')}/${String(comp.mes).padStart(2, '0')} · ${ultimoDia} de ${diasNoMes(comp)} dias`
            : '';
  return (
    <div className={styles.bar}>
      <div className={styles.picker}>
        <button
          type="button"
          aria-label="Competência anterior"
          disabled={!comp || estado === 'carregando'}
          onClick={() => comp && escolherCompetencia(somaMeses(comp, -1))}
        >
          <ChevronLeft />
        </button>
        <span className={styles.label}>
          <small>COMPETÊNCIA</small>
          <strong>{comp ? nomeMes(comp) : '—'}</strong>
        </span>
        <button
          type="button"
          aria-label="Próxima competência"
          disabled={naUltima || estado === 'carregando'}
          onClick={() => comp && escolherCompetencia(somaMeses(comp, 1))}
        >
          <ChevronRight />
        </button>
        {!naUltima && (
          <button
            type="button"
            className={styles.reset}
            onClick={() => escolherCompetencia(null)}
          >
            ATUAL
          </button>
        )}
      </div>
      {extra}
      <span
        className={`${styles.status} ${estado === 'erro' ? styles.error : ''}`}
      >
        {mensagem}
      </span>
    </div>
  );
}
