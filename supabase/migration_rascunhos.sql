-- ============================================================
-- Migração: rascunhos sincronizados entre aparelhos.
-- Rode no SQL Editor do Supabase. Sem isso o rascunho continua
-- funcionando, só que apenas no navegador onde foi preenchido.
-- ============================================================

create table if not exists public.rascunhos (
  chave text primary key,
  dados jsonb not null,
  salvo_em timestamptz not null default now()
);

alter table public.rascunhos enable row level security;

-- Se a segurança (migração v4) já foi rodada, NÃO abre a tabela de novo:
-- rodar este arquivo outra vez criava uma regra que deixava qualquer login
-- (mesmo não autorizado) ler e apagar os rascunhos.
do $$
begin
  if to_regprocedure('public.usuario_autorizado()') is not null then
    drop policy if exists "rascunhos_all_access" on public.rascunhos;
    drop policy if exists "rascunhos_autorizados" on public.rascunhos;
    create policy "rascunhos_autorizados" on public.rascunhos for all to authenticated
      using (public.usuario_autorizado()) with check (public.usuario_autorizado());
    revoke all on public.rascunhos from anon;
    grant select, insert, update, delete on public.rascunhos to authenticated;
  else
    drop policy if exists "rascunhos_all_access" on public.rascunhos;
    create policy "rascunhos_all_access" on public.rascunhos for all using (true) with check (true);
  end if;
end $$;
