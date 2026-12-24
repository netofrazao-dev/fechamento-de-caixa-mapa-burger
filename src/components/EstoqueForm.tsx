import { Link } from 'react-router-dom'
import { Check, Settings2, Smartphone } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { comQuantidade, montarLinhasEstoque, type LinhaEstoque } from '../lib/estoque'
import type { ProdutosEstoque } from '../lib/useProdutosEstoque'
import type { EstoqueSnapshot } from '../types/fechamento'

interface Props {
  value: EstoqueSnapshot
  onChange: (value: EstoqueSnapshot) => void
  produtos: ProdutosEstoque
  /** Lembra que dá para contar com o celular na mão (na tela da noite). */
  dicaCelular?: boolean
}

/** Contagem das bebidas dentro do relatório, um campo por produto (no celular ela tem uma tela só dela: ContagemEstoque). */
export default function EstoqueForm({ value, onChange, produtos, dicaCelular }: Props) {
  const { papel } = useAuth()
  if (!produtos.nomes) return <p className="text-sm text-gray-500 dark:text-gray-400">Buscando os produtos...</p>
  const linhas = montarLinhasEstoque(value.itens, produtos.nomes)

  return (
    <div className="space-y-3">
      {produtos.aviso && <p className="text-xs text-amber-800 dark:text-amber-300">{produtos.aviso}</p>}
      {linhas.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">Nenhum produto para contar. Eles são cadastrados pelo dono, em Cadastros.</p>
      ) : (
        <>
          {dicaCelular && (
            <p className="flex items-start gap-2 rounded-xl bg-gray-100 px-3 py-2.5 text-[13px] text-gray-700 dark:bg-gray-800 dark:text-gray-200">
              <Smartphone size={15} className="mt-px shrink-0" aria-hidden />
              <span>
                Para contar na frente das bebidas, abra o sistema no celular e toque em <strong>Contar o estoque</strong>. O que contar lá aparece aqui na hora.
              </span>
            </p>
          )}
          <NoTeclado linhas={linhas} onMudar={(produto, q) => onChange(comQuantidade(linhas, produto, q))} />
        </>
      )}
      {papel !== 'noite' && (
        <Link
          to="/cadastros#produtos-estoque"
          className="inline-flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-gray-700 hover:underline dark:text-gray-200"
        >
          <Settings2 size={15} aria-hidden /> Mudar os produtos ou a ordem deles
        </Link>
      )}
    </div>
  )
}

/** Um campo por produto. Enter passa para o próximo; vazio = não contado, 0 = não tem. */
function NoTeclado({ linhas, onMudar }: { linhas: LinhaEstoque[]; onMudar: (produto: string, quantidade: number | null) => void }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-2">
      {linhas.map((l) => (
        <label
          key={l.produto}
          className={`flex items-center justify-between gap-2 rounded-xl py-1.5 pl-3 pr-1.5 ${
            l.quantidade === null ? 'bg-gray-50 dark:bg-gray-800/60' : 'bg-green-50 ring-1 ring-green-200 dark:bg-green-950/30 dark:ring-green-900/60'
          }`}
        >
          <span className="flex min-w-0 items-center gap-1.5 text-sm leading-tight text-gray-800 dark:text-gray-100">
            {l.quantidade !== null && <Check size={14} strokeWidth={3} className="shrink-0 text-green-700 dark:text-green-400" aria-hidden />}
            <span className="min-w-0">
              {l.produto}
              {l.desativado && <span className="block text-xs text-gray-600 dark:text-gray-300">desativado</span>}
            </span>
          </span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="next"
            aria-label={`Quantidade de ${l.produto}`}
            className="h-10 w-16 shrink-0 rounded-lg border border-gray-300 bg-white px-2 text-right text-base font-semibold tabular-nums outline-none focus:border-marca-500 dark:border-gray-600 dark:bg-gray-900 dark:focus:border-marca-500"
            value={l.quantidade ?? ''}
            onChange={(e) => {
              const digitos = e.target.value.replace(/\D/g, '').slice(0, 5)
              onMudar(l.produto, digitos ? parseInt(digitos, 10) : null)
            }}
            onFocus={(e) => e.target.select()}
          />
        </label>
      ))}
    </div>
  )
}
