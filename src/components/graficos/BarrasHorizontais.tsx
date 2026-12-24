import { formatarMoeda } from '../../lib/calculations'

export interface ItemBarra {
  rotulo: string
  valor: number
  /** Texto pequeno ao lado do rótulo (ex.: "3 vales"). */
  detalhe?: string
}

interface Props {
  itens: ItemBarra[]
  /** 'moeda' (padrão) ou 'numero'. */
  formato?: 'moeda' | 'numero'
  /** Mostra a % de cada item sobre o total. */
  porcentagem?: boolean
  /** Linha de total no fim. */
  total?: boolean
  rotuloTotal?: string
  descricao: string
}

function pct(parte: number, total: number): string {
  const p = (parte / (total || 1)) * 100
  return parte > 0 && p < 0.5 ? '<1%' : `${Math.round(p)}%`
}

/** Barras horizontais de uma cor só, maior primeiro: o nome e o valor em texto, a barra só mostra o tamanho. */
export default function BarrasHorizontais({ itens, formato = 'moeda', porcentagem, total, rotuloTotal = 'Total', descricao }: Props) {
  const mostrar = (v: number) => (formato === 'moeda' ? formatarMoeda(v) : v.toLocaleString('pt-BR'))
  const lista = itens.filter((i) => i.valor > 0)
  const maior = Math.max(...lista.map((i) => i.valor), 0) || 1
  const soma = lista.reduce((a, i) => a + Math.round(i.valor * 100), 0) / 100
  if (lista.length === 0) return <p className="text-sm text-gray-600 dark:text-gray-300">Sem dados no período.</p>
  return (
    <figure aria-label={descricao} className="space-y-3">
      {lista.map((i) => (
        <div key={i.rotulo} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 leading-snug text-gray-800 dark:text-gray-200">
              {i.rotulo}
              {i.detalhe && <span className="text-xs text-gray-500 dark:text-gray-400"> · {i.detalhe}</span>}
            </span>
            <span className="flex shrink-0 items-baseline tabular-nums">
              <span className="font-semibold text-gray-900 dark:text-gray-100">{mostrar(i.valor)}</span>
              {porcentagem && <span className="w-10 text-right text-xs text-gray-500 dark:text-gray-400">{pct(i.valor, soma)}</span>}
            </span>
          </div>
          <div aria-hidden className="h-2 rounded-r-[4px] bg-[#eb6834] dark:bg-[#d95926]" style={{ width: `${Math.max(1, (i.valor / maior) * 100)}%` }} />
        </div>
      ))}
      {total && (
        <div className="flex justify-between border-t border-gray-200 pt-2.5 text-sm font-bold text-gray-900 dark:border-gray-800 dark:text-gray-100">
          <span>{rotuloTotal}</span>
          <span className={`tabular-nums ${porcentagem ? 'pr-10' : ''}`}>{mostrar(soma)}</span>
        </div>
      )}
    </figure>
  )
}
