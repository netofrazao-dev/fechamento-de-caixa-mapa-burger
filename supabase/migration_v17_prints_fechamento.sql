-- ============================================================
-- Migração v17: PRINTS NO FECHAMENTO.
--
--  * fechamentos ganha dois prints: imagem1 = "Print monitor LC" e
--    imagem2 = "Print resumo Brendi". Eles passam a ser colocados no
--    fechamento e continuam saindo no relatório (PDF do WhatsApp).
--  * Os prints dos relatórios antigos ficam onde estão.
--  * A cópia de segurança automática continua sem os prints (são pesados).
--
-- Não mexe em conta nenhuma. Rode no SQL Editor do Supabase DEPOIS da v16.
-- É UM BLOCO SÓ: aplica tudo ou nada. Pode rodar de novo sem problema.
-- ============================================================

do $migracao$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fechamentos' and column_name = 'responsavel'
  ) then
    raise exception 'Rode antes: migration_v16_quem_fechou.sql.';
  end if;

  alter table public.fechamentos add column if not exists imagem1 text;
  alter table public.fechamentos add column if not exists imagem2 text;
  comment on column public.fechamentos.imagem1 is 'Print monitor LC';
  comment on column public.fechamentos.imagem2 is 'Print resumo Brendi';
  if not exists (select 1 from pg_constraint where conname = 'fechamentos_imagens_tamanho') then
    alter table public.fechamentos add constraint fechamentos_imagens_tamanho
      check (coalesce(length(imagem1), 0) <= 4000000 and coalesce(length(imagem2), 0) <= 4000000);
  end if;

  if to_regprocedure('public.gerar_copia_seguranca(text)') is not null then
    execute $f$
      create or replace function public.gerar_copia_seguranca(p_origem text default 'automatica')
      returns jsonb
      language plpgsql
      security definer
      set search_path = public
      as $b$
      declare
        v_dados jsonb;
        v_qtd jsonb;
        v_id bigint;
        v_chave text;
      begin
        -- v17: os prints (do fechamento e do relatório) ficam de fora.
        v_dados := jsonb_build_object(
          'sistema', 'Mapa Burger - fechamento de caixa',
          'versao', 1,
          'gerada_em', now(),
          'fechamentos', coalesce((select jsonb_agg(to_jsonb(x) - 'imagem1' - 'imagem2' order by x.data, x.turno) from public.fechamentos x), '[]'::jsonb),
          'sangrias', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.sangrias x), '[]'::jsonb),
          'relatorios', coalesce((select jsonb_agg(to_jsonb(x) - 'imagem1' - 'imagem2' order by x.data) from public.relatorios x), '[]'::jsonb),
          'vales', coalesce((select jsonb_agg(to_jsonb(x) order by x.data, x.created_at) from public.vales x), '[]'::jsonb),
          'vales_meses_fechados', coalesce((select jsonb_agg(to_jsonb(x) order by x.mes) from public.vales_meses_fechados x), '[]'::jsonb),
          'vales_historico', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.vales_historico x), '[]'::jsonb),
          'acertos_mes', coalesce((select jsonb_agg(to_jsonb(x) order by x.mes) from public.acertos_mes x), '[]'::jsonb),
          'funcionarios', coalesce((select jsonb_agg(to_jsonb(x) order by x.nome) from public.funcionarios x), '[]'::jsonb),
          'pratos', coalesce((select jsonb_agg(to_jsonb(x) order by x.nome) from public.pratos x), '[]'::jsonb),
          'produtos_estoque', coalesce((select jsonb_agg(to_jsonb(x) order by x.ordem, x.nome) from public.produtos_estoque x), '[]'::jsonb),
          'dias_loja_fechada', coalesce((select jsonb_agg(to_jsonb(x) order by x.data) from public.dias_loja_fechada x), '[]'::jsonb)
        );

        v_qtd := '{}'::jsonb;
        foreach v_chave in array array['fechamentos', 'sangrias', 'relatorios', 'vales', 'vales_meses_fechados',
                                       'vales_historico', 'acertos_mes', 'funcionarios', 'pratos', 'produtos_estoque',
                                       'dias_loja_fechada'] loop
          v_qtd := v_qtd || jsonb_build_object(v_chave, jsonb_array_length(v_dados -> v_chave));
        end loop;

        insert into public.copias_seguranca (origem, tamanho_bytes, quantidades, dados)
        values (coalesce(p_origem, 'automatica'), octet_length(v_dados::text), v_qtd, v_dados)
        returning id into v_id;

        delete from public.copias_seguranca
        where id not in (select c.id from public.copias_seguranca c order by c.criada_em desc limit 10);

        return jsonb_build_object('id', v_id, 'quantidades', v_qtd);
      end;
      $b$
    $f$;
    revoke execute on function public.gerar_copia_seguranca(text) from public, anon, authenticated;
  end if;

  perform pg_notify('pgrst', 'reload schema');
end
$migracao$;
