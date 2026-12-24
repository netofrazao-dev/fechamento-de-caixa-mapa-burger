import { formatarMoeda } from '../../lib/calculations'
import { desenhoDaColuna, marcasDoEixo } from '../../lib/grafico'
import type { StatusFechamento } from '../../types/fechamento'
import ColunasPorDia from './ColunasPorDia'

export interface DiaGrafico {
  data: string // YYYY-MM-DD
  /** null = sem fechamento. */
  vendas: number | null
  diferenca?: number
  status?: StatusFechamento
}

interface Props {
  dias: DiaGrafico[]
  mediaAtual: number
  mediaAnterior?: number | null
  /** De onde é a segunda média (ex.: "de outubro"). */
  rotuloAnterior?: string
  /** Nome da média deste período (ex.: "Média da semana"). */
  rotuloMedia?: string
}

const RESULTADO: Record<StatusFechamento, string> = { fechou: 'Fechou certinho', sobrou: 'Sobrou', faltou: 'Faltou' }

/** Total do caixa de cada dia, com a linha da média (e a do período anterior, quando tem). */
export default function GraficoVendasDia({ dias, mediaAtual, mediaAnterior, rotuloAnterior = 'do mês anterior', rotuloMedia = 'Média do mês' }: Props) {
  const medias = [
    mediaAnterior ? { valor: mediaAnterior, nome: `Média ${rotuloAnterior}`, traco: '1.5 3', cor: 'stroke-gray-500 dark:stroke-gray-400' } : null,
    mediaAtual > 0 ? { valor: mediaAtual, nome: rotuloMedia, traco: '6 3', cor: 'stroke-gray-900 dark:stroke-gray-100' } : null,
  ].filter((m) => m !== null)
  return (
    <ColunasPorDia
      datas={dias.map((d) => d.data)}
      marcas={marcasDoEixo(0, Math.max(...dias.map((d) => d.vendas ?? 0), ...medias.map((m) => m.valor), 0))}
      descricao="Total do caixa de cada dia"
      coluna={(i, { x, largura, y }) => {
        const { vendas } = dias[i]
        if (vendas === null) {
          return <line x1={x + largura / 2} x2={x + largura / 2} y1={y(0) - 4} y2={y(0)} strokeWidth={1} className="stroke-gray-400 dark:stroke-gray-600" />
        }
        return vendas > 0 && <path d={desenhoDaColuna(x, largura, y(0), y(vendas))} className="fill-[#eb6834] dark:fill-[#d95926]" />
      }}
      linhas={({ x1, x2, y }) =>
        medias.map((m) => (
          <line key={m.nome} x1={x1} x2={x2} y1={y(m.valor)} y2={y(m.valor)} strokeWidth={1.5} strokeDasharray={m.traco} className={m.cor} />
        ))
      }
      balao={(i) => {
        const { vendas, status, diferenca = 0 } = dias[i]
        if (vendas === null) return <p className="font-bold">Sem fechamento</p>
        return (
          <>
            <p className="text-sm font-bold">Caixa {formatarMoeda(vendas)}</p>
            {status && (
              <p>
                {RESULTADO[status]}
                {status !== 'fechou' && ` ${formatarMoeda(Math.abs(diferenca))}`}
              </p>
            )}
          </>
        )
      }}
      legenda={[...medias].reverse().map((m) => (
        <span key={m.nome} className="flex items-center gap-1.5">
          <svg width={18} height={4} aria-hidden>
            <line x1={0} x2={18} y1={2} y2={2} strokeWidth={1.5} strokeDasharray={m.traco} className={m.cor} />
          </svg>
          {m.nome} <strong className="font-semibold text-gray-900 dark:text-gray-100">{formatarMoeda(m.valor)}</strong>
        </span>
      ))}
    />
  )
}
