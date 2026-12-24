-- ============================================================
-- Migração v16: QUEM FECHOU O CAIXA.
--
--  * fechamentos e relatorios ganham "responsavel": o nome de quem fechou
--    o caixa / fez o relatório. Os antigos ficam sem nome. Não mexe em
--    conta nenhuma.
--  * funcionarios ganha "fecha_caixa": quem aparece para escolher no
--    fechamento. Já deixa marcados Brenner, Neto, Diogo e Luciano (cadastra
--    quem ainda não estiver na lista). Depois é só mudar em Cadastros.
--
-- Rode no SQL Editor do Supabase DEPOIS da v15. É UM BLOCO SÓ: aplica
-- tudo ou nada. Pode rodar de novo sem problema: os nomes só são marcados
-- na primeira vez, então não desfaz o que você mudar em Cadastros.
-- ============================================================

do $migracao$
declare
  v_nome text;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fechamentos' and column_name = 'brendi_obs'
  ) then
    raise exception 'Rode antes: migration_v15_obs_brendi.sql.';
  end if;

  alter table public.fechamentos add column if not exists responsavel text;
  if not exists (select 1 from pg_constraint where conname = 'fechamentos_responsavel_tamanho') then
    alter table public.fechamentos
      add constraint fechamentos_responsavel_tamanho check (responsavel is null or length(responsavel) between 1 and 80);
  end if;

  alter table public.relatorios add column if not exists responsavel text;
  if not exists (select 1 from pg_constraint where conname = 'relatorios_responsavel_tamanho') then
    alter table public.relatorios
      add constraint relatorios_responsavel_tamanho check (responsavel is null or length(responsavel) between 1 and 80);
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'funcionarios' and column_name = 'fecha_caixa'
  ) then
    alter table public.funcionarios add column fecha_caixa boolean not null default false;
    foreach v_nome in array array['Brenner', 'Neto', 'Diogo', 'Luciano'] loop
      -- Mesmo nome (sem ligar para acento e maiúscula)...
      update public.funcionarios set fecha_caixa = true
        where public.normalizar_nome(nome) = public.normalizar_nome(v_nome);
      -- ...ou cadastrado com sobrenome ("Luciano Souza")...
      if not found then
        update public.funcionarios set fecha_caixa = true
          where public.normalizar_nome(nome) like public.normalizar_nome(v_nome) || ' %';
      end if;
      -- ...ou ainda não cadastrado.
      if not found then
        insert into public.funcionarios (nome, fecha_caixa) values (v_nome, true);
      end if;
    end loop;
  end if;

  perform pg_notify('pgrst', 'reload schema');
end
$migracao$;
