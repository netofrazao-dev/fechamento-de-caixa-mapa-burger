-- ============================================================
-- Migração v14: TURNO DA NOITE.
--
--  - Relatório do dia passa a ser por turno: um da manhã e um da noite
--    no mesmo dia (os relatórios antigos ficam como "manhã").
--  - Vales ganham o turno (o vale lançado no relatório da noite sai do
--    caixa da noite). Os antigos ficam como "manhã".
--  - A lista de acesso ganha o PAPEL de cada login:
--      'dono'  = acesso a tudo (como sempre foi);
--      'noite' = só o turno da noite: fechamento e relatório da noite,
--                vales lançados na noite e as listas que eles usam.
--                Não vê nem mexe no turno da manhã, nos vales dos outros,
--                no acerto, nos resumos, nas cópias, nem exclui nada.
--
-- Rode no SQL Editor do Supabase DEPOIS da v13. É UM BLOCO SÓ: aplica
-- tudo ou nada. Pode rodar de novo sem problema.
--
-- Para dar acesso ao rapaz da noite (depois de criar o login dele em
-- Authentication → Users → Add user, com "Auto Confirm User"):
--   insert into public.usuarios_autorizados (email, nome, papel)
--   values ('email@exemplo.com', 'Nome', 'noite')
--   on conflict (email) do update set papel = 'noite', ativo = true;
-- ============================================================

do $migracao$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fechamentos' and column_name = 'total_vendas_lc'
  ) then
    raise exception 'Rode antes: migration_v13_total_vendas.sql.';
  end if;
  if to_regprocedure('public.usuario_autorizado()') is null then
    raise exception 'Rode antes: migration_v4_seguranca.sql.';
  end if;

  -- ---------------- Papel de cada login ----------------
  alter table public.usuarios_autorizados add column if not exists papel text not null default 'dono';
  alter table public.usuarios_autorizados drop constraint if exists usuarios_autorizados_papel_valido;
  alter table public.usuarios_autorizados
    add constraint usuarios_autorizados_papel_valido check (papel in ('dono', 'noite'));

  -- Dono: acesso a tudo. (Todas as regras antigas usam esta função, então o
  -- login da noite fica de fora delas automaticamente.)
  execute $f$
    create or replace function public.usuario_autorizado()
    returns boolean
    language sql
    stable
    security definer
    set search_path = public
    as $b$
      select coalesce(
        (nullif(nullif(current_setting('request.jwt.claims', true), ''), 'null')::jsonb ->> 'role') = 'authenticated',
        false
      )
      and exists (
        select 1 from public.usuarios_autorizados u
        where u.ativo and u.email = public.email_usuario_atual()
          and coalesce(to_jsonb(u) ->> 'papel', 'dono') = 'dono'
      )
    $b$
  $f$;

  -- Login da noite.
  execute $f$
    create or replace function public.usuario_noite()
    returns boolean
    language sql
    stable
    security definer
    set search_path = public
    as $b$
      select coalesce(
        (nullif(nullif(current_setting('request.jwt.claims', true), ''), 'null')::jsonb ->> 'role') = 'authenticated',
        false
      )
      and exists (
        select 1 from public.usuarios_autorizados u
        where u.ativo and u.email = public.email_usuario_atual() and u.papel = 'noite'
      )
    $b$
  $f$;

  -- O app pergunta o papel de quem entrou ('dono', 'noite' ou null = sem acesso).
  execute $f$
    create or replace function public.papel_usuario()
    returns text
    language sql
    stable
    security definer
    set search_path = public
    as $b$
      select case when public.usuario_autorizado() then 'dono' when public.usuario_noite() then 'noite' end
    $b$
  $f$;

  revoke execute on function public.usuario_noite() from public, anon;
  revoke execute on function public.papel_usuario() from public, anon;
  grant execute on function public.usuario_noite() to authenticated;
  grant execute on function public.papel_usuario() to authenticated;

  -- ---------------- Relatório por turno ----------------
  alter table public.relatorios add column if not exists turno text not null default 'manha';
  alter table public.relatorios drop constraint if exists relatorios_turno_valido;
  alter table public.relatorios add constraint relatorios_turno_valido check (turno in ('manha', 'noite'));
  drop index if exists public.relatorios_data_uk;
  if not exists (select 1 from public.relatorios group by data, turno having count(*) > 1) then
    create unique index if not exists relatorios_data_turno_uk on public.relatorios (data, turno);
  else
    raise notice 'Há mais de um relatório no mesmo dia e turno; trava de um relatório por turno não ativada.';
  end if;

  -- ---------------- Vales por turno ----------------
  alter table public.vales add column if not exists turno text not null default 'manha';
  alter table public.vales drop constraint if exists vales_turno_valido;
  alter table public.vales add constraint vales_turno_valido check (turno in ('manha', 'noite'));
  create index if not exists idx_vales_data_turno on public.vales (data, turno);

  -- ---------------- O que o login da noite pode fazer ----------------
  -- Fechamento e relatório: só os da noite (ver, criar e alterar; excluir, não).
  drop policy if exists fechamentos_noite_ler on public.fechamentos;
  drop policy if exists fechamentos_noite_criar on public.fechamentos;
  drop policy if exists fechamentos_noite_alterar on public.fechamentos;
  create policy fechamentos_noite_ler on public.fechamentos for select to authenticated
    using (public.usuario_noite() and turno = 'noite');
  create policy fechamentos_noite_criar on public.fechamentos for insert to authenticated
    with check (public.usuario_noite() and turno = 'noite');
  create policy fechamentos_noite_alterar on public.fechamentos for update to authenticated
    using (public.usuario_noite() and turno = 'noite') with check (public.usuario_noite() and turno = 'noite');

  drop policy if exists relatorios_noite_ler on public.relatorios;
  drop policy if exists relatorios_noite_criar on public.relatorios;
  drop policy if exists relatorios_noite_alterar on public.relatorios;
  create policy relatorios_noite_ler on public.relatorios for select to authenticated
    using (public.usuario_noite() and turno = 'noite');
  create policy relatorios_noite_criar on public.relatorios for insert to authenticated
    with check (public.usuario_noite() and turno = 'noite');
  create policy relatorios_noite_alterar on public.relatorios for update to authenticated
    using (public.usuario_noite() and turno = 'noite') with check (public.usuario_noite() and turno = 'noite');

  -- Sangrias antigas (ligadas ao fechamento): só as dos fechamentos da noite.
  drop policy if exists sangrias_noite on public.sangrias;
  create policy sangrias_noite on public.sangrias for all to authenticated
    using (public.usuario_noite() and exists (select 1 from public.fechamentos f where f.id = fechamento_id and f.turno = 'noite'))
    with check (public.usuario_noite() and exists (select 1 from public.fechamentos f where f.id = fechamento_id and f.turno = 'noite'));

  -- Vales: só os lançados na noite (ver, lançar e marcar como excluído).
  drop policy if exists vales_noite_ler on public.vales;
  drop policy if exists vales_noite_criar on public.vales;
  drop policy if exists vales_noite_alterar on public.vales;
  create policy vales_noite_ler on public.vales for select to authenticated
    using (public.usuario_noite() and turno = 'noite');
  create policy vales_noite_criar on public.vales for insert to authenticated
    with check (public.usuario_noite() and turno = 'noite');
  create policy vales_noite_alterar on public.vales for update to authenticated
    using (public.usuario_noite() and turno = 'noite') with check (public.usuario_noite() and turno = 'noite');

  -- Listas usadas no relatório (só leitura; funcionário novo pode ser cadastrado).
  drop policy if exists funcionarios_noite_ler on public.funcionarios;
  drop policy if exists funcionarios_noite_criar on public.funcionarios;
  create policy funcionarios_noite_ler on public.funcionarios for select to authenticated using (public.usuario_noite());
  create policy funcionarios_noite_criar on public.funcionarios for insert to authenticated with check (public.usuario_noite());
  drop policy if exists pratos_noite_ler on public.pratos;
  create policy pratos_noite_ler on public.pratos for select to authenticated using (public.usuario_noite());
  if to_regclass('public.produtos_estoque') is not null then
    drop policy if exists produtos_estoque_noite_ler on public.produtos_estoque;
    create policy produtos_estoque_noite_ler on public.produtos_estoque for select to authenticated using (public.usuario_noite());
  end if;
  -- Para saber se o mês dos vales / o acerto está fechado (trava os lançamentos).
  drop policy if exists vales_meses_fechados_noite_ler on public.vales_meses_fechados;
  create policy vales_meses_fechados_noite_ler on public.vales_meses_fechados for select to authenticated using (public.usuario_noite());
  if to_regclass('public.acertos_mes') is not null then
    drop policy if exists acertos_mes_noite_ler on public.acertos_mes;
    create policy acertos_mes_noite_ler on public.acertos_mes for select to authenticated using (public.usuario_noite());
  end if;

  -- Rascunhos compartilhados (PC e celular): só os da noite e as fotos.
  drop policy if exists rascunhos_noite on public.rascunhos;
  create policy rascunhos_noite on public.rascunhos for all to authenticated
    using (public.usuario_noite() and (chave like 'mapa-burger-rascunho-%-noite' or chave like 'mapa-burger-foto-%'))
    with check (public.usuario_noite() and (chave like 'mapa-burger-rascunho-%-noite' or chave like 'mapa-burger-foto-%'));

  perform pg_notify('pgrst', 'reload schema');
end
$migracao$;
