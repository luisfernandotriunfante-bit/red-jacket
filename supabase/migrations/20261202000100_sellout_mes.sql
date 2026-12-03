-- Leitura das telas de Sell Out por competência (mês), sem varrer a base inteira.
-- Índice por mês só para Movimentações. As funções são security definer porque, sob RLS,
-- o Postgres não usa índice de expressão jsonb (o filtro não é "leakproof") e varria a base
-- inteira até estourar o tempo. O acesso por papel é aplicado aqui dentro, igual à política
-- engine_base_rows_select: gestão vê tudo; supervisor só a equipe; vendedor só o próprio código.
create index if not exists engine_base_rows_mov_mes_idx
  on public.engine_base_rows (run_id, ((data->>'ano_mov')::int), ((data->>'mes_mov')::int))
  where engine = 'movimentacoes';

-- Última competência com movimento na versão vigente (procura mês a mês pelo índice).
create or replace function public.sellout_ultimo_mes()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with r as (
    select id from public.engine_runs
    where engine = 'movimentacoes' and finalized
    order by created_at desc limit 1
  ),
  meses as (
    select g,
      extract(year from date_trunc('month', current_date) + make_interval(months => 2 - g))::int as ano,
      extract(month from date_trunc('month', current_date) + make_interval(months => 2 - g))::int as mes
    from generate_series(0, 60) g
  )
  select jsonb_build_object('run', r.id, 'ano', m.ano, 'mes', m.mes)
  from r cross join meses m
  where exists (
    select 1 from public.engine_base_rows e
    where e.engine = 'movimentacoes' and e.run_id = r.id
      and (e.data->>'ano_mov')::int = m.ano and (e.data->>'mes_mov')::int = m.mes
  )
  order by m.g
  limit 1
$$;

-- Movimento de um mês agregado por dia × cliente × vendedor × produto × classe × situação.
create or replace function public.sellout_mes(p_ano int, p_mes int)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with r as (
    select id from public.engine_runs
    where engine = 'movimentacoes' and finalized
    order by created_at desc limit 1
  ),
  p as (
    select
      public.app_is('ceo', 'admin', 'gerente') as gestao,
      public.app_is('supervisor') as sup,
      public.app_supervisor_code() as sup_cod,
      public.app_is('vendedor') as vend,
      public.app_vendedor_code() as vend_cod
  ),
  b as (
    select e.data
    from r
    cross join p
    join public.engine_base_rows e
      on e.engine = 'movimentacoes' and e.run_id = r.id
    where (e.data->>'ano_mov')::int = p_ano
      and (e.data->>'mes_mov')::int = p_mes
      and (
        p.gestao
        or (p.sup and (
          e.data->>'equipe_cod' = p.sup_cod
          or e.data->>'cod_supervisor_novo' = p.sup_cod))
        or (p.vend and (
          e.data->>'vendedor_cod' = p.vend_cod
          or e.data->>'cod_vendedor_novo' = p.vend_cod
          or e.data->>'cod_vendedor_antigo' = p.vend_cod))
      )
  ),
  n as (
    select
      (data->>'dia_mov')::int as dia,
      coalesce(data->>'cnpj_cpf_cliente', '') as cnpj,
      coalesce(data->>'vendedor_cod', data->>'cod_vendedor_novo', data->>'cod_vendedor_antigo', '') as vend,
      coalesce(data->>'equipe_cod', data->>'cod_supervisor_novo', '') as equipe,
      coalesce(nullif(data->>'ean', ''), 'COD:' || coalesce(data->>'codprod_novo', data->>'item_codigo_antigo', '?')) as produto,
      data->>'classe_movimento' as classe,
      data->>'situacao_faturamento' as sit,
      coalesce((data->>'valor_oficial')::numeric, 0) as valor,
      coalesce((data->>'qtd_unidades')::numeric, 0) as qtd,
      coalesce((data->>'icms_st')::numeric, 0) as st,
      coalesce(data->>'pedido', data->>'nota_fiscal') as pedido
    from b
  )
  select jsonb_build_object(
    'run', (select id from r),
    'ano', p_ano,
    'mes', p_mes,
    'linhas', coalesce((
      select jsonb_agg(jsonb_build_array(dia, cnpj, vend, equipe, produto, classe, sit, valor, qtd, st))
      from (
        select dia, cnpj, vend, equipe, produto, classe, sit,
          round(sum(valor), 2) as valor, sum(qtd) as qtd, round(sum(st), 2) as st
        from n group by 1, 2, 3, 4, 5, 6, 7
      ) x
    ), '[]'::jsonb),
    'pedidos', coalesce((
      select jsonb_agg(jsonb_build_array(dia, cnpj, vend, equipe, sit, pedidos))
      from (
        select dia, cnpj, vend, equipe, sit, count(distinct pedido) as pedidos
        from n where classe = 'VENDA' and pedido is not null
        group by 1, 2, 3, 4, 5
      ) y
    ), '[]'::jsonb)
  )
$$;

revoke execute on function public.sellout_ultimo_mes() from public, anon;
revoke execute on function public.sellout_mes(int, int) from public, anon;
grant execute on function public.sellout_ultimo_mes() to authenticated;
grant execute on function public.sellout_mes(int, int) to authenticated;
