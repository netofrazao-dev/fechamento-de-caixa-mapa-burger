import { useState } from 'react'
import { X } from 'lucide-react'
import type { PrintSalvo } from '../lib/usePrintsDoFechamento'

/** Miniaturas dos prints: um toque abre grande, outro fecha. */
export default function MiniaturasPrints({
  prints,
  podeRemover,
  onRemover,
}: {
  prints: PrintSalvo[]
  podeRemover?: (nome: string) => boolean
  onRemover?: (nome: string) => void
}) {
  const [aberto, setAberto] = useState<string | null>(null)
  return (
    <ul className="grid grid-cols-2 gap-3">
      {prints.map((p) => {
        const grande = aberto === p.nome
        return (
          <li key={p.nome} className={`space-y-1 ${grande ? 'col-span-2' : ''}`}>
            <p className="text-xs font-medium text-gray-600 dark:text-gray-300">{p.nome}</p>
            <div className="relative overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={() => setAberto(grande ? null : p.nome)}
                aria-expanded={grande}
                aria-label={`${grande ? 'Diminuir' : 'Ver grande'}: ${p.nome}`}
                className="block w-full"
              >
                <img src={p.dataUrl} alt={p.nome} className={grande ? 'w-full h-auto' : 'w-full aspect-square object-cover'} />
              </button>
              {onRemover && podeRemover?.(p.nome) && (
                <button
                  type="button"
                  onClick={() => onRemover(p.nome)}
                  className="absolute top-1.5 right-1.5 rounded-full bg-black/70 p-1.5 text-white"
                  aria-label={`Remover ${p.nome}`}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
