import type { ReactNode } from 'react'
import { formatarMoeda } from '../lib/calculations'

interface Props {
  titulo: string
  /** null = não há fechamento (mostra só o texto). */
  valores: { abertura: number; suprimento: number; suprimentoObs: string; fechamento: number } | null
  children?: ReactNode
}

/** Abertura, suprimento e fechamento do dinheiro: vêm do fechamento do caixa, não se digita de novo no relatório. */
export default function DadosDoFechamento({ titulo, valores, children }: Props) {
  return (
    <div className="rounded-xl bg-gray-50 dark:bg-gray-800/60 px-3.5 py-3 space-y-2" aria-label="Dados do fechamento do dia">
      <p className="text-[13px] font-medium text-gray-600 dark:text-gray-300">{titulo}</p>
      {valores && (
        <>
          <dl className="flex flex-wrap gap-x-6 gap-y-2">
            {[
              ['Abertura', valores.abertura],
              ['Suprimento', valores.suprimento],
              ['Fechamento', valores.fechamento],
            ].map(([rotulo, valor]) => (
              <div key={rotulo}>
                <dt className="text-[11px] text-gray-500 dark:text-gray-400">{rotulo}</dt>
                <dd className="text-base font-semibold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(Number(valor))}</dd>
              </div>
            ))}
          </dl>
          {valores.suprimento > 0 && valores.suprimentoObs && (
            <p className="text-[11px] text-gray-600 dark:text-gray-300">Suprimento: {valores.suprimentoObs}</p>
          )}
        </>
      )}
      {children}
    </div>
  )
}
