-- ============================================================
-- Migração v13: TOTAL DE VENDAS DO LC no fechamento.
--
--  O LC mostra um "Total de vendas" que já desconta a abertura do
--  caixa e o resto. O fechamento passa a guardar esse valor, e o
--  sistema calcula:
--      Total de vendas do dia = Total de vendas do LC + tudo do Brendi
--      (PIX, cartões e dinheiro)
--  (no Brendi tudo é venda: não tem abertura de caixa).
--  Fechamentos antigos ficam com 0 (= não informado).
--
-- Rode no SQL Editor do Supabase DEPOIS da v10. É UM BLOCO SÓ: aplica
-- tudo ou nada. Pode rodar de novo sem problema.
-- ============================================================

do $migracao$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fechamentos' and column_name = 'suprimento'
  ) then
    raise exception 'Rode antes: migration_v10_marmitas_suprimento.sql.';
  end if;

  alter table public.fechamentos add column if not exists total_vendas_lc numeric(12,2) not null default 0;
  if not exists (select 1 from pg_constraint where conname = 'fechamentos_total_vendas_lc_valido') then
    alter table public.fechamentos
      add constraint fechamentos_total_vendas_lc_valido check (total_vendas_lc >= 0);
  end if;

  perform pg_notify('pgrst', 'reload schema');
end
$migracao$;
