import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { BaseRow } from '../../engines/core/types';
import {
  listCommercialSellers,
  listCommercialTeams,
  type CommercialSeller,
  type CommercialTeam,
} from '../settings/teamStorage';
import { loadBase } from './bases';
import { montarCatalogo, type Catalogo } from './catalog';
import {
  carregarMes,
  compKey,
  somaMeses,
  ultimaCompetencia,
  type Competencia,
  type Mes,
} from './salesMonth';
import { ultimoDiaComMovimento } from './selloutCalc';

// ---- competência escolhida (compartilhada entre as sub-abas do Sell Out)
let escolhida: Competencia | null = null;
const ouvintes = new Set<() => void>();
export function escolherCompetencia(c: Competencia | null) {
  escolhida = c;
  ouvintes.forEach((f) => f());
}
function useEscolhida() {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => escolhida,
  );
}

export type SellOutData = {
  estado: 'carregando' | 'pronto' | 'vazio' | 'erro';
  erro?: string;
  comp: Competencia | null;
  ultima: Competencia | null;
  atual: Mes | null;
  anterior: Mes | null;
  anoAnterior: Mes | null;
  ultimoDia: number;
  catalogo: Catalogo | null;
  clientes: BaseRow[];
  cortes: BaseRow[];
  equipes: CommercialTeam[];
  vendedores: CommercialSeller[];
};

const vazio: SellOutData = {
  estado: 'carregando',
  comp: null,
  ultima: null,
  atual: null,
  anterior: null,
  anoAnterior: null,
  ultimoDia: 0,
  catalogo: null,
  clientes: [],
  cortes: [],
  equipes: [],
  vendedores: [],
};

const seguro = <T>(p: Promise<T>, padrao: T) => p.catch(() => padrao);

/** Dados do Sell Out da competência escolhida (ou da última com movimento). */
export function useSellout(): SellOutData {
  const pedido = useEscolhida();
  const pedidoKey = pedido ? compKey(pedido) : 'ultima';
  const [state, setState] = useState<{ key: string; data: SellOutData }>({
    key: '',
    data: vazio,
  });

  useEffect(() => {
    let vivo = true;
    const done = (data: SellOutData) => {
      if (vivo) setState({ key: pedidoKey, data });
    };
    void (async () => {
      try {
        const ultima = await ultimaCompetencia();
        const comp = pedido ?? ultima;
        if (!comp) {
          done({ ...vazio, estado: 'vazio' });
          return;
        }
        const [
          atual,
          anterior,
          anoAnterior,
          produtos,
          clientes,
          cortes,
          equipes,
          vendedores,
        ] = await Promise.all([
          carregarMes(comp),
          seguro(carregarMes(somaMeses(comp, -1)), null),
          seguro(carregarMes(somaMeses(comp, -12)), null),
          seguro(loadBase('produtos'), []),
          seguro(loadBase('clientes'), []),
          seguro(loadBase('cortes'), []),
          seguro(listCommercialTeams(), []),
          seguro(listCommercialSellers(), []),
        ]);
        done({
          estado: 'pronto',
          comp,
          ultima,
          atual,
          anterior,
          anoAnterior,
          ultimoDia: ultimoDiaComMovimento(atual),
          catalogo: montarCatalogo(produtos),
          clientes,
          cortes,
          equipes,
          vendedores,
        });
      } catch (error) {
        done({
          ...vazio,
          estado: 'erro',
          erro: error instanceof Error ? error.message : String(error),
        });
      }
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoKey]);

  return state.key === pedidoKey
    ? state.data
    : { ...state.data, estado: 'carregando' };
}

/** Meses anteriores para tendência (carregados aos poucos, sem travar a tela). */
export function useHistorico(comp: Competencia | null, meses: number) {
  const [lidos, setLidos] = useState<Map<string, Mes>>(() => new Map());
  const alvo = comp
    ? Array.from({ length: meses }, (_, i) => somaMeses(comp, i - meses + 1))
    : [];
  const key = alvo.map(compKey).join(',');
  useEffect(() => {
    let vivo = true;
    for (const k of key ? key.split(',') : []) {
      const [ano, mes] = k.split('-').map(Number);
      void carregarMes({ ano: ano ?? 0, mes: mes ?? 1 })
        .then((m) => {
          if (vivo)
            setLidos((atual) => {
              if (atual.has(k)) return atual;
              const next = new Map(atual);
              next.set(k, m);
              return next;
            });
        })
        .catch(() => undefined);
    }
    return () => {
      vivo = false;
    };
  }, [key]);
  return useMemo(
    () => (key ? key.split(',') : []).map((k) => lidos.get(k) ?? null),
    [key, lidos],
  );
}
