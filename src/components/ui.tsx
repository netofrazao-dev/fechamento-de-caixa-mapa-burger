import type { ReactNode } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Sun, type LucideIcon } from 'lucide-react'
import { formatarMoeda } from '../lib/calculations'
import { somarMeses } from '../lib/vales'

/**
 * Peças visuais pequenas, repetidas em várias telas
 * (para todas terem o mesmo jeito e ficar fácil de bater o olho).
 */

/** Ícone num quadradinho colorido (laranja = destaque, cinza = neutro). */
export function IconeBloco({ icone: Icone, tom = 'marca' }: { icone: LucideIcon; tom?: 'marca' | 'neutro' }) {
  return (
    <span
      aria-hidden
      className={`flex items-center justify-center w-9 h-9 shrink-0 rounded-xl ${
        tom === 'marca'
          ? 'bg-marca-100 text-marca-800 dark:bg-marca-950/60 dark:text-marca-300'
          : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
      }`}
    >
      <Icone size={18} />
    </span>
  )
}

/** Título de um cartão: ícone + título + uma linha curta de explicação. */
export function CabecalhoBloco({
  icone,
  titulo,
  subtitulo,
  acao,
}: {
  icone?: LucideIcon
  titulo: ReactNode
  subtitulo?: ReactNode
  acao?: ReactNode
}) {
  return (
    <div className="flex items-center gap-3">
      {icone && <IconeBloco icone={icone} />}
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-bold text-gray-900 dark:text-gray-100">{titulo}</h2>
        {subtitulo && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{subtitulo}</p>}
      </div>
      {acao}
    </div>
  )
}

/**
 * Grupo de campos dentro de uma seção, com um rótulo pequeno em cima.
 * `apagado`: campos que só ficam registrados (não entram em conta) — fundo cinza.
 */
export function Subgrupo({ titulo, apagado, children }: { titulo: string; apagado?: boolean; children: ReactNode }) {
  return (
    <div className={apagado ? 'rounded-xl bg-gray-50 dark:bg-gray-800/50 p-3 space-y-2.5' : 'space-y-2.5'}>
      <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{titulo}</p>
      {children}
    </div>
  )
}

/** "Adicionar" no fim de uma lista: largo, fácil de acertar com o dedo. */
export function BotaoAdicionar({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-marca-300 dark:border-marca-800 bg-marca-50 dark:bg-marca-950/30 py-2.5 text-sm font-semibold text-marca-800 dark:text-marca-300 hover:bg-marca-100 dark:hover:bg-marca-950/60 disabled:opacity-50"
    >
      <Plus size={16} aria-hidden /> {children}
    </button>
  )
}

/** Faixa com o total de um bloco (bem visível). */
export function LinhaTotal({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="flex justify-between items-center rounded-xl bg-marca-50 dark:bg-marca-950/40 ring-1 ring-marca-200 dark:ring-marca-900 px-3.5 py-2.5">
      <span className="text-sm font-semibold text-marca-900 dark:text-marca-200">{rotulo}</span>
      <span className="text-base font-bold tabular-nums text-gray-900 dark:text-gray-50">{formatarMoeda(valor)}</span>
    </div>
  )
}

/**
 * Escolha do mês: setas para o anterior/próximo e o nome do mês no meio
 * (tocar no nome abre o calendário do aparelho).
 */
export function SeletorMes({
  mes,
  nome,
  onTrocar,
  className = 'cartao',
}: {
  mes: string
  /** Ex.: "dezembro de 2026". */
  nome: string
  onTrocar: (mes: string) => void
  className?: string
}) {
  const mover = (delta: number) => onTrocar(somarMeses(mes, delta))
  const botao = 'p-2.5 rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
  return (
    <section className={`${className} p-2 flex items-center gap-2`}>
      <button type="button" onClick={() => mover(-1)} className={botao} aria-label="Mês anterior">
        <ChevronLeft size={20} />
      </button>
      <label className="relative flex-1 flex items-center justify-center gap-2 rounded-xl py-2 hover:bg-gray-50 dark:hover:bg-gray-800/60 cursor-pointer">
        <CalendarDays size={17} className="text-marca-700 dark:text-marca-400" aria-hidden />
        <span className="text-base font-bold text-gray-900 dark:text-gray-100">{nome.charAt(0).toUpperCase() + nome.slice(1)}</span>
        <input
          type="month"
          aria-label="Mês"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          value={mes}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker?.()
            } catch {
              // navegador sem calendário de mês: as setas continuam funcionando
            }
          }}
          onChange={(e) => e.target.value && onTrocar(e.target.value)}
        />
      </label>
      <button type="button" onClick={() => mover(1)} className={botao} aria-label="Próximo mês">
        <ChevronRight size={20} />
      </button>
    </section>
  )
}

/** Selo "Manhã" nos fechamentos e relatórios antigos (a loja hoje só abre à noite, que não precisa de selo). */
export function SeloManha() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-gray-800 px-2 py-0.5 text-[11px] font-bold text-gray-700 dark:text-gray-200">
      <Sun size={11} aria-hidden /> Manhã
    </span>
  )
}
