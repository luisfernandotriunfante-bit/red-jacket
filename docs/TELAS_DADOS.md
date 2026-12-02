# Telas × dados dos motores

Inventário KPI a KPI das abas **Sell out** e **Estoque**: o que o sistema antigo (Blue Jacket)
mostrava, o que a tela atual mostra, de onde vem o número e o que ainda falta.

Legenda: ✅ ligado ao motor · 🆕 criado agora (não existia na tela nova) · ⚠️ ligado com regra a
confirmar · ⛔ falta dado (nenhum motor entrega).

## Como as telas leem os dados

- **Movimentações** (≈300 mil linhas) não é baixado inteiro: a função `sellout_mes(ano, mês)` agrega
  no banco a competência pedida por dia × cliente × vendedor × produto × classe × situação
  (≈1 s, ≈10 mil linhas por mês). O índice `engine_base_rows_mov_mes_idx` torna a leitura por mês
  rápida. A função respeita o RLS: supervisor e vendedor só recebem as próprias linhas.
- **Produtos, Clientes, Cortes, Compras** são bases pequenas, lidas uma vez por sessão
  (`src/features/data/bases.ts`).
- **Equipes e vendedores** vêm do cadastro de Equipes (metas financeira e de positivação).
- Todas as regras de cálculo ficam em `src/features/data/selloutCalc.ts` (com testes), usadas pelas
  três sub-abas do Sell out: o mesmo número aparece igual em todas.
- **Competência**: abre na última com movimento e pode navegar mês a mês (seletor no topo).
  Nada preso a datas: com arquivos de teste antigos, abre no último mês que eles trazem.

### Regras (confirmar com o Luis)

| Termo                | Regra adotada                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------- |
| Faturado             | VENDA com situação FATURADO (bruto, sem descontar devolução — igual ao sistema antigo)               |
| A faturar            | VENDA com situação A_FATURAR                                                                         |
| Sell out / Realizado | Faturado + A faturar                                                                                 |
| Líquido              | Faturado + Devoluções (devolução já vem negativa)                                                    |
| Bonificação          | fora do sell out, mostrada à parte                                                                   |
| Positivado           | cliente com venda faturada > 0 na competência                                                        |
| A positivar          | cliente só com venda a faturar (Resumo) / carteira Colgate sem compra (Clientes)                     |
| Ticket médio         | Faturado ÷ pedidos faturados distintos (pedido; no ERP antigo, a nota)                               |
| Margem bruta ⚠️      | 1 − (custo fin. × qtd) ÷ (valor − ICMS ST), só nas linhas com custo no motor Produtos                |
| Ritmo / status       | realizado ÷ (meta × dias úteis seg–sáb já passados ÷ dias úteis do mês): ≥95% no ritmo, ≥80% atenção |
| Comparações          | mês anterior e ano anterior sempre **até o mesmo dia** do mês (comparação justa)                     |

## Sell out › Resumo

| KPI                                                                        | Sistema antigo | Agora                   | Fonte                                                                           |
| -------------------------------------------------------------------------- | -------------- | ----------------------- | ------------------------------------------------------------------------------- |
| Sell out (faturado / a faturar / realizado × meta)                         | ✓ donut        | ✅                      | Movimentações + metas de Equipes                                                |
| Positivação (positivados / a positivar × meta)                             | ✓ donut        | ✅                      | Movimentações + metas; sem meta usa a carteira Colgate                          |
| Carteira Colgate (potencial)                                               | —              | 🆕                      | Clientes (`em_carteira_colgate`)                                                |
| Margem                                                                     | —              | ⚠️ ligado               | Produtos (`custo_fin`) × Movimentações; meta de margem ⛔ (não existe cadastro) |
| Lucro bruto                                                                | —              | 🆕                      | idem                                                                            |
| Devoluções (R$ e % do faturado, pp × mês anterior)                         | ✓              | ✅                      | Movimentações                                                                   |
| Cortes (itens e R$)                                                        | ✓              | ✅                      | motor Cortes                                                                    |
| Bonificações (R$, % e pp)                                                  | ✓              | ✅                      | Movimentações                                                                   |
| Ticket médio                                                               | ✓              | 🆕 na tela nova         | Movimentações (pedidos)                                                         |
| Mês anterior (total e até o mesmo dia)                                     | —              | ✅                      | Movimentações                                                                   |
| Ano anterior (mesmo mês até o mesmo dia)                                   | —              | 🆕                      | Movimentações                                                                   |
| Desempenho diário (sell out, faturado, a faturar, positivados)             | ✓              | ✅                      | Movimentações                                                                   |
| Variação diária                                                            | —              | ✅                      | contra o mesmo dia do mês anterior                                              |
| Detalhe do dia (clientes, vendedor, valores)                               | ✓              | 🆕                      | Movimentações + Clientes + Equipes                                              |
| Filtro por equipe                                                          | —              | 🆕                      | Equipes                                                                         |
| Desempenho por linha (Creme Dental, Esc+Enx+Fio, Sabonetes, Hair, Limpeza) | ✓              | ✅                      | Produtos (subcategoria da indústria → linha)                                    |
| Linha: crescimento                                                         | —              | ✅                      | contra o mesmo mês do ano anterior                                              |
| Linha: tendência 8 meses                                                   | —              | ✅                      | Movimentações (carrega aos poucos)                                              |
| Linha: positivados                                                         | ✓              | ✅ (no lugar de "Meta") | Movimentações                                                                   |
| Linha: margem                                                              | —              | ⚠️                      | igual à margem geral                                                            |
| Linha: meta                                                                | —              | ⛔                      | não há meta por linha cadastrada                                                |

## Sell out › Gerencial

| KPI                                                                                          | Sistema antigo | Agora                           | Fonte                                          |
| -------------------------------------------------------------------------------------------- | -------------- | ------------------------------- | ---------------------------------------------- |
| Resultado da filial (faturado, a faturar, meta, %)                                           | ✓              | ✅                              | Movimentações + metas                          |
| Ritmo das equipes                                                                            | —              | ✅                              | ritmo pelos dias úteis                         |
| Positivação da filial                                                                        | —              | ✅                              | cada cliente contado uma vez                   |
| Equipes → vendedores (faturado, a faturar, meta, atingimento, positivação, vs. mês anterior) | ✓              | ✅                              | Movimentações (camada de vendedores) + Equipes |
| Ranking                                                                                      | ✓              | ✅                              | por atingimento; sem meta, por faturado        |
| Códigos sem cadastro em Equipes                                                              | —              | 🆕 grupo próprio                | aparece o que a auditoria aponta               |
| Pódio                                                                                        | ✓              | coberto pelo ranking (medalhas) |                                                |

## Sell out › Clientes

| KPI                                               | Sistema antigo   | Agora                                    | Fonte                                                |
| ------------------------------------------------- | ---------------- | ---------------------------------------- | ---------------------------------------------------- |
| Positivados, faturamento, a faturar               | ✓                | ✅                                       | Movimentações                                        |
| A positivar (lista)                               | ✓ (aba Carteira) | 🆕 alternância Positivados / A positivar | Clientes (carteira Colgate)                          |
| Clientes em risco (queda > 10%)                   | —                | ✅                                       | vs. mês anterior até o mesmo dia                     |
| Concentração (20% maiores)                        | —                | ✅                                       | Movimentações                                        |
| Filtros faixa, perfil, rede, cidade, vendedor     | ✓                | ✅                                       | Clientes                                             |
| Vendedor do cliente                               | ✓                | ✅                                       | quem mais vendeu ao cliente no mês                   |
| Movimento do cliente (data, tipo, produto, valor) | ✓                | ✅                                       | Movimentações + Produtos                             |
| Dias sem comprar                                  | ✓                | ✅ na lista A positivar                  | Clientes (carteira)                                  |
| Canal / fonte                                     | ✓                | ⛔                                       | não há canal no motor Clientes (só cluster/ambiente) |

## Estoque

| KPI                                                                    | Sistema antigo      | Agora                                          | Fonte                                                                            |
| ---------------------------------------------------------------------- | ------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------- |
| Estoque a custo / à venda / projetado                                  | ✓                   | ✅ (nomes de coluna corrigidos)                | Produtos (`est_disponivel`, `custo_fin`, `pm_preco_com_st`)                      |
| Em trânsito / a receber                                                | ✓                   | ✅                                             | Compras: carteira aberta + faturada ainda sem entrada                            |
| Rupturas, SKUs disponíveis, reservado, cobertura                       | ✓                   | ✅                                             | Produtos (`giro_dia`)                                                            |
| Curva ABC                                                              | ✓                   | ✅                                             | venda do mês em unidades (Movimentações)                                         |
| Ficha: disponível, reservado, bloqueado, avariado                      | ✓                   | ✅ (avariado 🆕 na tela nova)                  | Produtos                                                                         |
| Ficha: última entrada (data, nota, qtd, custo)                         | ✓                   | 🆕 na tela nova                                | Compras (entradas registradas)                                                   |
| Ficha: venda no mês × mesmo período do ano anterior                    | —                   | ✅                                             | Movimentações                                                                    |
| Ficha: preços e custos                                                 | ✓                   | ✅                                             | Produtos                                                                         |
| Ficha: sortimento, lançamento                                          | ✓                   | ✅ (lançamento 🆕)                             | Produtos                                                                         |
| Ficha: cadastro (EAN, cód. fornecedor, SKU Colgate, fator caixa, peso) | ✓                   | ✅                                             | Produtos                                                                         |
| Ficha: NCM, tributação, comprador                                      | ✓                   | ⛔/parcial                                     | NCM existe no motor; tributação e comprador não                                  |
| Notas: a receber / recebidas, valor, previsão                          | ✓                   | ✅                                             | Compras (carteira Colgate + entradas do ERP, sem contar a mesma nota duas vezes) |
| Itens de foco / lançamentos / PEX                                      | ✓ (marcação manual) | ✅ marcação manual da tela (fica no navegador) | —                                                                                |

## O que ainda falta (próximos passos)

1. **Metas por linha e meta de margem**: não existe cadastro; precisa de uma tela de metas (ou
   colunas novas em Equipes).
2. **Visão por data de emissão** (o 8022 tem as duas datas): hoje as telas usam a data de
   movimentação.
3. **Notas e itens de foco** ainda guardam marcações só no navegador; passar para o banco quando
   houver mais de um usuário.
4. **Margem** depende de qual custo é o oficial (custo financeiro × custo real) — confirmar.
