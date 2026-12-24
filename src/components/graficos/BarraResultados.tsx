import type { StatusFechamento } from '../../types/fechamento'

const PARTES: [StatusFechamento, string, string, string, string][] = [
  ['fechou', 'Fechou certinho', '✓', 'bg-green-600 dark:bg-green-500', 'text-green-700 dark:text-green-400'],
  ['sobrou', 'Sobrou', '+', 'bg-blue-600 dark:bg-blue-500', 'text-blue-700 dark:text-blue-400'],
  ['faltou', 'Faltou', '−', 'bg-red-600 dark:bg-red-500', 'text-red-700 dark:text-red-400'],
]

/** Em quantas noites o caixa fechou, sobrou e faltou: uma barra dividida e os números embaixo. */
export default function BarraResultados(props: Record<StatusFechamento, number>) {
  if (!(props.fechou + props.sobrou + props.faltou)) return null
  return (
    <figure aria-label="Em quantas noites o caixa fechou, sobrou e faltou" className="space-y-2.5">
      <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-[4px]">
        {PARTES.map(([parte, , , cor]) => props[parte] > 0 && <div key={parte} className={cor} style={{ flex: props[parte] }} />)}
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {PARTES.map(([parte, nome, sinal, , cor]) => (
          <div key={parte} className="flex flex-col-reverse">
            <dt className="text-xs text-gray-600 dark:text-gray-300">{nome}</dt>
            <dd className={`text-xl font-bold ${props[parte] > 0 ? cor : 'text-gray-400 dark:text-gray-500'}`}>
              <span aria-hidden className="mr-1 text-sm">
                {sinal}
              </span>
              {props[parte]}
            </dd>
          </div>
        ))}
      </dl>
    </figure>
  )
}
