import type { ReactNode } from 'react'
import { Check } from 'lucide-react'

const PASSOS = ['Fechamento', 'Relatório', 'Enviar'] as const
export type PassoNoite = (typeof PASSOS)[number]

interface Props {
  /** Passo em que a pessoa está (nenhum = já terminou tudo). */
  atual?: PassoNoite
  feitos: PassoNoite[]
  /** O que fazer agora. */
  children?: ReactNode
}

/**
 * A entrega da noite: fechamento, relatório e envio são feitos em seguida, pela mesma pessoa,
 * antes de ir embora. Mostra em que passo está e o que falta.
 */
export default function PassosNoite({ atual, feitos, children }: Props) {
  return (
    <section aria-label="Entrega da noite" className="cartao p-4 space-y-3">
      <ol className="flex items-center gap-1.5">
        {PASSOS.map((passo, i) => {
          const feito = feitos.includes(passo)
          const aqui = passo === atual
          return (
            <li key={passo} aria-current={aqui ? 'step' : undefined} className={`flex items-center gap-1.5 ${i > 0 ? 'flex-1' : ''}`}>
              {i > 0 && <span aria-hidden className={`h-0.5 min-w-2 flex-1 rounded-full ${feito || aqui ? 'bg-marca-300 dark:bg-marca-800' : 'bg-gray-200 dark:bg-gray-700'}`} />}
              <span
                aria-hidden
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  feito
                    ? 'bg-green-700 text-white dark:bg-green-600'
                    : aqui
                      ? 'bg-marca-700 text-white'
                      : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
                }`}
              >
                {feito ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <span className={`text-[13px] ${aqui ? 'font-bold text-gray-900 dark:text-gray-50' : 'font-medium text-gray-600 dark:text-gray-300'}`}>
                {passo}
                {feito && <span className="sr-only"> (feito)</span>}
              </span>
            </li>
          )
        })}
      </ol>
      {children && <div className="space-y-1.5 text-sm text-gray-700 dark:text-gray-200">{children}</div>}
    </section>
  )
}
