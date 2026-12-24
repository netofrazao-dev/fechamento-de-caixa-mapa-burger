import { formatarMoeda } from '../../lib/calculations'
import { desenhoDaColuna, marcasDoEixo } from '../../lib/grafico'
import { statusPorDiferenca } from '../../lib/relatorioResumo'
import ColunasPorDia from './ColunasPorDia'

export interface DiaSobraFalta {
  data: string
  /** null = sem fechamento */
  diferenca: number | null
}

/**
 * Sobra (azul, para cima) e falta (vermelho, para baixo) de cada dia, a partir da linha do zero.
 * O dia que fechou certinho fica marcado no zero.
 */
export default function GraficoSobraFalta({ dias }: { dias: DiaSobraFalta[] }) {
  const valores = dias.map((d) => d.diferenca ?? 0)
  return (
    <ColunasPorDia
      datas={dias.map((d) => d.data)}
      marcas={marcasDoEixo(Math.min(...valores, 0), Math.max(...valores, 0))}
      altura={160}
      descricao="Sobra e falta de dinheiro em cada dia: colunas para cima são sobra, para baixo são falta"
      coluna={(i, { x, largura, y }) => {
        const { diferenca } = dias[i]
        if (diferenca === null) return null
        if (statusPorDiferenca(diferenca) === 'fechou') {
          return <circle cx={x + largura / 2} cy={y(0)} r={Math.min(4, Math.max(2, largura / 2))} className="fill-green-600 dark:fill-green-500" />
        }
        return (
          <path
            d={desenhoDaColuna(x, largura, y(0), y(diferenca))}
            className={diferenca > 0 ? 'fill-[#2a78d6] dark:fill-[#3987e5]' : 'fill-[#e34948] dark:fill-[#e66767]'}
          />
        )
      }}
      balao={(i) => {
        const { diferenca } = dias[i]
        const status = diferenca === null ? null : statusPorDiferenca(diferenca)
        return (
          <p className="text-sm font-bold">
            {status === null
              ? 'Sem fechamento'
              : status === 'fechou'
                ? 'Fechou certinho'
                : `${status === 'sobrou' ? 'Sobrou' : 'Faltou'} ${formatarMoeda(Math.abs(diferenca ?? 0))}`}
          </p>
        )
      }}
      legenda={
        <>
          <Cor nome="Sobrou" classe="rounded-sm bg-[#2a78d6] dark:bg-[#3987e5]" />
          <Cor nome="Faltou" classe="rounded-sm bg-[#e34948] dark:bg-[#e66767]" />
          <Cor nome="Fechou certinho" classe="rounded-full bg-green-600 dark:bg-green-500" />
        </>
      }
    />
  )
}

function Cor({ nome, classe }: { nome: string; classe: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={`h-2.5 w-2.5 ${classe}`} /> {nome}
    </span>
  )
}
