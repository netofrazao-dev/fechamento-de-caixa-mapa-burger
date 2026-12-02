import { useId, useState, type ReactNode } from 'react'
import { AlertCircle, ChevronDown, type LucideIcon } from 'lucide-react'

interface Props {
  titulo: string
  /** Resumo mostrado com a seção fechada (ex.: "3 item(ns)"). */
  resumo?: string
  /** true = o resumo é de algo preenchido (aparece em destaque); false = vazio (fica apagado). */
  preenchido?: boolean
  /** Ícone ao lado do título (ajuda a achar a seção de relance). */
  icone?: LucideIcon
  /** Texto curto explicando o que vai nesta seção (aparece aberto). */
  ajuda?: string
  /** Destaca a seção (ex.: falta preencher algo obrigatório). */
  alerta?: boolean
  defaultAberto?: boolean
  children: ReactNode
}

/** Resumos que significam "nada preenchido" (ficam apagados). */
const VAZIO = /^(nenhum|nenhuma|0 |0\/|total: 0$|sem )/i

export default function Secao({ titulo, resumo, preenchido, icone: Icone, ajuda, alerta, defaultAberto = false, children }: Props) {
  const [aberto, setAberto] = useState(defaultAberto)
  const id = useId()
  const temAlgo = preenchido ?? (resumo ? !VAZIO.test(resumo.trim()) : false)

  return (
    <section
      className={`cartao overflow-hidden ${alerta ? 'ring-2 ring-red-400 dark:ring-red-700' : ''}`}
    >
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-controls={id}
        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          {Icone && (
            <span
              className={`flex items-center justify-center w-9 h-9 shrink-0 rounded-xl ${
                alerta
                  ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                  : temAlgo
                    ? 'bg-marca-100 text-marca-800 dark:bg-marca-950/60 dark:text-marca-300'
                    : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400'
              }`}
              aria-hidden
            >
              <Icone size={18} />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
              {titulo}
              {alerta && <AlertCircle size={15} className="text-red-600 dark:text-red-400 shrink-0" aria-label="Precisa de atenção" />}
            </h2>
            {resumo && !aberto && (
              <p
                className={`text-xs mt-0.5 truncate ${
                  alerta
                    ? 'font-semibold text-red-700 dark:text-red-400'
                    : temAlgo
                      ? 'font-semibold text-gray-700 dark:text-gray-200'
                      : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                {resumo}
              </p>
            )}
          </div>
        </div>
        <ChevronDown
          size={18}
          className={`text-gray-500 dark:text-gray-400 shrink-0 transition-transform ${aberto ? 'rotate-180' : ''}`}
        />
      </button>
      {aberto && (
        <div id={id} className="px-4 pb-4 pt-1 space-y-3 border-t border-gray-100 dark:border-gray-800">
          {ajuda && <p className="text-xs text-gray-500 dark:text-gray-400 pt-2">{ajuda}</p>}
          {children}
        </div>
      )}
    </section>
  )
}
