import { Trash2 } from 'lucide-react'
import type { Sangria } from '../types/fechamento'
import { formatarMoeda } from '../lib/calculations'
import { somarValores } from '../lib/vales'
import CampoMoeda from './CampoMoeda'
import { BotaoAdicionar } from './ui'

interface Props {
  value: Sangria[]
  onChange: (value: Sangria[]) => void
  placeholderMotivo?: string
  textoAdicionar?: string
  /** Nome de cada linha para leitores de tela: "Valor da linha 1", "Valor da compra 1"... */
  nomeLinha?: (i: number) => string
}

/** Lista de valor + motivo (sangrias). Valor sem motivo fica marcado em vermelho. */
export default function ListaValorMotivo({
  value,
  onChange,
  placeholderMotivo = 'Motivo (obrigatório)',
  textoAdicionar = 'Adicionar sangria',
  nomeLinha = (i) => `da linha ${i + 1}`,
}: Props) {
  const adicionar = () => onChange([...value, { valor: 0, motivo: '' }])
  const remover = (i: number) => onChange(value.filter((_, idx) => idx !== i))
  const atualizar = (i: number, campo: keyof Sangria, v: string | number) =>
    onChange(value.map((s, idx) => (idx === i ? { ...s, [campo]: v } : s)))

  const total = somarValores(value.map((s) => s.valor))

  return (
    <div className="@container space-y-3">
      {value.map((s, i) => {
        const semMotivo = s.valor > 0 && !s.motivo.trim()
        return (
          <div key={i} className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-1 gap-y-2 @md:flex-nowrap @md:gap-x-2">
              <div className="order-1 flex-1 @md:w-32 @md:flex-none">
                <CampoMoeda compacto ariaLabel={`Valor ${nomeLinha(i)}`} value={s.valor} onChange={(v) => atualizar(i, 'valor', v)} />
              </div>
              <input
                type="text"
                maxLength={200}
                placeholder={placeholderMotivo}
                aria-label={`Motivo ${nomeLinha(i)}`}
                aria-invalid={semMotivo}
                className={`campo order-3 basis-full px-2.5! py-2! @md:order-2 @md:flex-1 @md:basis-auto ${semMotivo ? 'border-red-500! dark:border-red-700!' : ''}`}
                value={s.motivo}
                onChange={(e) => atualizar(i, 'motivo', e.target.value)}
              />
              <button
                type="button"
                onClick={() => remover(i)}
                className="order-2 -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-200/70 hover:text-red-700 @md:order-3 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-red-400"
                aria-label={`Remover ${nomeLinha(i).replace(/^d[aeo] /, '')}`}
                title="Tirar"
              >
                <Trash2 size={17} />
              </button>
            </div>
            {semMotivo && <p className="pl-1 text-xs font-medium text-red-700 dark:text-red-400">Escreva o motivo.</p>}
          </div>
        )
      })}
      {value.length > 0 && (
        <p className="px-1 text-right text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">Total: {formatarMoeda(total)}</p>
      )}
      <BotaoAdicionar onClick={adicionar}>{textoAdicionar}</BotaoAdicionar>
    </div>
  )
}
