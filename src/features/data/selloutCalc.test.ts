import { describe, expect, it } from 'vitest';
import { montarCatalogo, linhaComercial } from './catalog';
import { lerMes } from './salesMonth';
import {
  agruparPor,
  filtrar,
  porDia,
  porLinha,
  ritmo,
  statusMeta,
  totais,
} from './selloutCalc';

const raw = {
  run: 'r1',
  linhas: [
    // dia, cnpj, vend, equipe, produto, classe, sit, valor, qtd, st
    [1, 'A', '431', '542', '789A', 'VENDA', 'FATURADO', 100, 10, 10],
    [1, 'B', '431', '542', '789B', 'VENDA', 'A_FATURAR', 50, 5, 0],
    [2, 'A', '416', '542', '789B', 'DEVOLUCAO', 'FATURADO', -20, -2, 0],
    [2, 'C', '0416', '600', '789A', 'BONIFICACAO', 'FATURADO', 30, 3, 0],
    [3, 'C', '416', '600', '789A', 'VENDA', 'FATURADO', 200, 20, 20],
  ],
  pedidos: [
    [1, 'A', '431', '542', 'FATURADO', 2],
    [3, 'C', '416', '600', 'FATURADO', 1],
  ],
};
const mes = lerMes(raw, { ano: 2026, mes: 11 });
const catalogo = montarCatalogo([
  {
    ean: '789A',
    codprod: '1',
    descricao: 'CD COLGATE TOTAL 90G',
    custo_fin: 6,
  },
  { ean: '789B', codprod: '2', descricao: 'ESCOVA DENTAL X', custo_fin: 0 },
]);

describe('sell out', () => {
  it('separa faturado, a faturar, devolução e bonificação', () => {
    const t = totais(mes.linhas, mes.pedidos, catalogo);
    expect(t.faturado).toBe(300);
    expect(t.aFaturar).toBe(50);
    expect(t.realizado).toBe(350);
    expect(t.devolucoes).toBe(-20);
    expect(t.bonificacoes).toBe(30);
    expect(t.liquido).toBe(280);
    expect(t.positivados).toBe(2);
    expect(t.aPositivar).toBe(1);
    expect(t.ticketMedio).toBe(100);
    // receita sem ST = 90 + 180 = 270; custo = 6*30 = 180
    expect(t.margem).toBeCloseTo(1 - 180 / 270);
  });

  it('monta o diário com dias futuros vazios e variação contra o mês anterior', () => {
    const ant = lerMes(
      { linhas: [[1, 'X', '1', '1', '789A', 'VENDA', 'FATURADO', 50, 1, 0]] },
      { ano: 2026, mes: 10 },
    );
    const dias = porDia({ ano: 2026, mes: 11 }, mes.linhas, 3, ant.linhas);
    expect(dias).toHaveLength(30);
    expect(dias[0]).toMatchObject({
      sellOut: 150,
      faturado: 100,
      positivados: 2,
      positivadosFat: 1,
      variacao: 200,
    });
    expect(dias[3]?.sellOut).toBeNull();
  });

  it('agrupa por linha comercial pelo catálogo', () => {
    const l = porLinha(mes.linhas, catalogo);
    expect(l.map((x) => x.linha)).toEqual(['Creme Dental', 'Esc + Enx + Fio']);
    expect(l[0]?.share).toBe(100);
  });

  it('filtra por equipe/vendedor ignorando zeros à esquerda', () => {
    expect(filtrar(mes.linhas, { vendedor: '0416' })).toHaveLength(3);
    expect(filtrar(mes.linhas, { equipe: '542' })).toHaveLength(3);
  });

  it('agrega por vendedor', () => {
    const g = agruparPor(mes.linhas, (l) => l.vend.replace(/^0+/, ''));
    expect(g.get('416')).toMatchObject({
      faturado: 200,
      devolucoes: -20,
      positivados: 1,
    });
  });

  it('ritmo conta segunda a sábado e status considera o mês decorrido', () => {
    const r = ritmo({ ano: 2026, mes: 11 }, 15);
    expect(r.total).toBe(25);
    expect(statusMeta(50, 100, 0.5)).toBe('NO RITMO');
    expect(statusMeta(30, 100, 0.5)).toBe('CRÍTICO');
    expect(statusMeta(30, null, 0.5)).toBe('SEM META');
  });

  it('classifica linhas pela subcategoria em inglês ou português', () => {
    expect(linhaComercial({ subcategoria: 'TOOTHPASTE' })).toBe('Creme Dental');
    expect(linhaComercial({ subcategoria: 'MOUTHWASH' })).toBe(
      'Esc + Enx + Fio',
    );
    expect(linhaComercial({ descricao: 'SAB PROTEX 85G' })).toBe('Sabonetes');
    expect(linhaComercial({ descricao: 'QUALQUER' })).toBe('Outros');
  });
});
