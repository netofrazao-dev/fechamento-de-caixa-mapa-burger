-- ============================================================
-- Migração v15: OBSERVAÇÃO DO BRENDI no fechamento.
--
--  Um texto opcional na parte do Brendi (ex.: "comanda 1234 fechada no
--  Brendi, mas paga em dinheiro no balcão"). Só informação: não mexe em
--  conta nenhuma e não precisa de ajuste.
--
-- Rode no SQL Editor do Supabase DEPOIS da v14. É UM BLOCO SÓ: aplica
-- tudo ou nada. Pode rodar de novo sem problema.
-- ============================================================

do $migracao$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'relatorios' and column_name = 'turno'
  ) then
    raise exception 'Rode antes: migration_v14_turno_noite.sql.';
  end if;

  alter table public.fechamentos add column if not exists brendi_obs text;
  if not exists (select 1 from pg_constraint where conname = 'fechamentos_brendi_obs_tamanho') then
    alter table public.fechamentos
      add constraint fechamentos_brendi_obs_tamanho check (brendi_obs is null or length(brendi_obs) <= 500);
  end if;

  perform pg_notify('pgrst', 'reload schema');
end
$migracao$;
