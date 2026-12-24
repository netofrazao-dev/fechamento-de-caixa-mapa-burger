import { useContext, useId, useState, type ReactNode } from 'react'
import { AlertCircle, ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react'
import { DestinoContext, idDoLugar, type Lugar } from '../lib/destino'

interface Props {
  titulo: string
  /** Resumo mostrado com a seção fechada (ex.: "3 itens"). */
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
  /** Nome do lugar: quem pula para ele (aba Enviar) já encontra a seção aberta e destacada. */
  lugar?: Lugar
  /** Lugares que ficam dentro desta seção (pular para um deles também abre a seção). */
  dentro?: Lugar[]
  /** Em vez de abrir aqui embaixo, leva para outra tela (ex.: contagem do estoque no celular). */
  onAbrir?: () => void
  children: ReactNode
}

/** Resumos que significam "nada preenchido" (ficam apagados). */
const VAZIO = /^(nenhum|nenhuma|nada |0 |0\/|total: 0$|sem )/i

export default function Secao({ titulo, resumo, preenchido, icone: Icone, ajuda, alerta, defaultAberto = false, lugar, dentro, onAbrir, children }: Props) {
  const [abertoAqui, setAberto] = useState(defaultAberto)
  const aberto = abertoAqui && !onAbrir
  const id = useId()
  const destino = useContext(DestinoContext)
  const aqui = Boolean(destino && destino.lugar === lugar)
  const abrir = destino && (aqui || dentro?.includes(destino.lugar)) ? destino.vez : 0
  const [atendido, setAtendido] = useState(0)
  if (abrir && abrir !== atendido) {
    setAtendido(abrir)
    setAberto(true)
  }
  const temAlgo = preenchido ?? (resumo ? !VAZIO.test(resumo.trim()) : false)

  return (
    <section
      id={lugar ? idDoLugar(lugar) : undefined}
      className={`cartao scroll-mt-28 overflow-hidden lg:scroll-mt-3 ${
        aqui ? 'ring-2 ring-marca-500' : alerta ? 'ring-2 ring-red-400 dark:ring-red-700' : ''
      }`}
    >
      <button
        type="button"
        onClick={onAbrir ?? (() => setAberto((a) => !a))}
        aria-expanded={onAbrir ? undefined : aberto}
        aria-controls={onAbrir ? undefined : id}
        className="linha-toque flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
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
                className={`mt-0.5 truncate text-[13px] ${
                  alerta
                    ? 'font-semibold text-red-700 dark:text-red-400'
                    : temAlgo
                      ? 'font-semibold text-gray-700 dark:text-gray-200'
                      : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                {resumo}
              </p>
            )}
          </div>
        </div>
        {onAbrir ? (
          <ChevronRight size={18} className="text-gray-500 dark:text-gray-400 shrink-0" />
        ) : (
          <ChevronDown
            size={18}
            className={`text-gray-500 dark:text-gray-400 shrink-0 transition-transform ${aberto ? 'rotate-180' : ''}`}
          />
        )}
      </button>
      {aberto && (
        <div id={id} className="px-4 pb-4 pt-1 space-y-3 border-t border-gray-100 dark:border-gray-800">
          {ajuda && <p className="pt-2 text-[13px] text-gray-600 dark:text-gray-300">{ajuda}</p>}
          {children}
        </div>
      )}
    </section>
  )
}
