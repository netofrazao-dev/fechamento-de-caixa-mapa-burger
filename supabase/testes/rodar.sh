#!/usr/bin/env bash
# Roda todas as migrações num Postgres limpo (duas vezes, pra provar que
# podem ser repetidas) e depois os testes. Usa as variáveis PG* do psql.
set -euo pipefail
cd "$(dirname "$0")/.."
PSQL="psql -X -q -v ON_ERROR_STOP=1"

$PSQL -f testes/preparar.sql >/dev/null 2>&1
$PSQL -f schema.sql >/dev/null 2>&1
$PSQL -f testes/dados_antigos.sql

# A v4 precisa de um e-mail de verdade no lugar do exemplo.
sed "s/COLOQUE_SEU_EMAIL_AQUI/dono@teste.com/" migration_v4_seguranca.sql > /tmp/v4_teste.sql

MIGRACOES="migration_vales.sql migration_rascunhos.sql migration_vales_v2.sql migration_v3_cadastros_integridade.sql
  migration_v5_manter_ativo.sql /tmp/v4_teste.sql migration_v6_copias_seguranca.sql migration_v7_acerto_mes.sql
  migration_v8_produtos_estoque.sql migration_v9_loja_fechada.sql migration_v10_marmitas_suprimento.sql
  migration_v12_remover_cozinha.sql migration_v13_total_vendas.sql migration_v14_turno_noite.sql migration_v15_obs_brendi.sql
  migration_v16_quem_fechou.sql migration_v17_prints_fechamento.sql"

for rodada in 1 2; do
  for f in $MIGRACOES; do
    # Cada arquivo vai como um comando só, igual ao SQL Editor do Supabase.
    $PSQL -c "$(cat "$f")" >/dev/null 2>&1 || { echo "ERRO na migração $f (rodada $rodada)"; $PSQL -c "$(cat "$f")"; exit 1; }
  done
  echo "migrações ok (rodada $rodada)"
done

# Sem trocar o e-mail, a v4 tem que se recusar a rodar.
if $PSQL -c "$(cat migration_v4_seguranca.sql)" >/dev/null 2>&1; then
  echo "ERRO: a v4 rodou sem trocar o e-mail"; exit 1
fi
echo "v4 recusa rodar sem e-mail: ok"

# Alguém roda de novo só o arquivo dos rascunhos (o README manda rodar "se ainda não tem a tabela"):
# não pode reabrir a tabela. O teste confere logo abaixo.
$PSQL -c "$(cat migration_rascunhos.sql)" >/dev/null 2>&1 || { echo "ERRO ao rodar de novo migration_rascunhos.sql"; exit 1; }

$PSQL -f testes/testes.sql 2>&1 | sed -n 's/^psql:.*NOTICE:  //p; s/^NOTICE:  //p; /TODOS OS TESTES/p; /FALHOU/p; /ERROR/p'

# Alguém roda de novo UM arquivo só, com o sistema em uso: nada pode mudar (nem regra de acesso,
# nem função, nem dado). Migração nova entra em MIGRACOES e passa por aqui também.
$PSQL -f testes/sistema_em_uso.sql
foto() { # estrutura e dados do banco $1, sem comentários e sem depender da ordem das linhas
  pg_dump -s -n public "$1" | grep -v '^\\\|^ *--\|^$'
  pg_dump -a --inserts -n public "$1" | grep '^INSERT\|setval' | sort
}
BANCO=${PGDATABASE:-postgres}
COPIA=mapa_teste_um_por_um
PASTA=$(mktemp -d)
trap 'rm -rf "$PASTA"; dropdb --if-exists --maintenance-db=template1 $COPIA 2>/dev/null || true' EXIT
foto "$BANCO" > "$PASTA/antes"
mudou=0
for f in schema.sql $MIGRACOES; do
  dropdb --if-exists --maintenance-db=template1 $COPIA 2>/dev/null
  createdb --maintenance-db=template1 -T "$BANCO" $COPIA
  $PSQL -d $COPIA -c "$(cat "$f")" >/dev/null 2>"$PASTA/erro" || { echo "ERRO ao rodar de novo só $f"; cat "$PASTA/erro"; mudou=1; continue; }
  foto $COPIA > "$PASTA/depois"
  if ! diff "$PASTA/antes" "$PASTA/depois" > "$PASTA/dif"; then
    echo "FALHOU: rodar de novo só $f muda o banco:"; cut -c1-200 "$PASTA/dif" | head -20; mudou=1
  fi
done
[ $mudou = 0 ] || exit 1
echo "cada arquivo pode ser rodado de novo sozinho sem mudar nada: ok"
