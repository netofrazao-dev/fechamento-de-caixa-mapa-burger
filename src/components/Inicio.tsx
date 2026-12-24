import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CircleAlert, ChevronRight } from 'lucide-react'
import { diaDaSemana, formatarDataBr } from '../lib/datas'
import { maiuscula } from '../lib/texto'
import { hojeDaLoja, noitePassouDaMeiaNoite, saudacao } from '../lib/turno'
import type { Fechamento, RelatorioDiario } from '../types/fechamento'
import LinhaNoite from './LinhaNoite'
import { CabecalhoPagina } from './ui'

/** Partes iguais do início do dono e do login da noite. */

/** "Boa noite!" e o dia em que a loja está (de madrugada, ainda é o da noite que começou). */
export function Saudacao() {
  const hoje = hojeDaLoja()
  const semana = diaDaSemana(hoje)
  return (
    <CabecalhoPagina
      titulo={`${saudacao()}!`}
      subtitulo={`${noitePassouDaMeiaNoite() ? `Noite de ${semana}` : maiuscula(semana)}, ${formatarDataBr(hoje)}`}
    />
  )
}

export interface Pendencia {
  texto: string
  link: string
  acao: string
  /** Outra saída além do botão principal (ex.: "Loja fechada"). */
  outra?: ReactNode
}

/** O que ficou por terminar, cada um com o botão que resolve. */
export function Pendencias({ itens, erro }: { itens: Pendencia[]; erro?: string | null }) {
  if (itens.length === 0) return null
  return (
    <section
      aria-label="Precisa de atenção"
      className="rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/40"
    >
      <h2 className="flex items-center gap-1.5 text-sm font-bold text-amber-950 dark:text-amber-200">
        <CircleAlert size={17} aria-hidden /> Precisa de atenção
      </h2>
      <ul className="divide-y divide-amber-200/80 dark:divide-amber-900/70">
        {itens.map((p) => (
          <li key={p.texto} className="py-3 first:pt-2 last:pb-0">
            <p className="text-sm text-amber-950 dark:text-amber-100">{p.texto}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link to={p.link} className={BOTAO_PENDENCIA}>
                {p.acao}
              </Link>
              {p.outra}
            </div>
          </li>
        ))}
      </ul>
      {erro && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-800 dark:text-red-300">
          {erro}
        </p>
      )}
    </section>
  )
}

const BOTAO_PENDENCIA =
  'inline-flex min-h-10 items-center rounded-xl bg-white px-4 text-sm font-semibold text-amber-950 shadow-sm transition-colors hover:bg-amber-100 disabled:opacity-50 dark:bg-gray-900 dark:text-amber-100 dark:hover:bg-gray-800'

export function BotaoPendencia({ onClick, disabled, children }: { onClick: () => void; disabled: boolean; children: ReactNode }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={BOTAO_PENDENCIA}>
      {children}
    </button>
  )
}

/** Título de um bloco, com o atalho "Ver ..." do lado. */
export function TituloComAtalho({ titulo, atalho, para }: { titulo: string; atalho: string; para: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="titulo-bloco">{titulo}</h2>
      <Link to={para} className="-my-2 -mr-2 inline-flex shrink-0 items-center gap-0.5 rounded-lg p-2 text-sm font-semibold text-marca-800 dark:text-marca-300">
        {atalho} <ChevronRight size={16} aria-hidden />
      </Link>
    </div>
  )
}

/** As noites anteriores, para bater o olho em como cada uma fechou. */
export function UltimasNoites({ fechamentos, relatorios }: { fechamentos: Fechamento[]; relatorios: RelatorioDiario[] }) {
  if (fechamentos.length === 0) return null
  return (
    <section aria-label="Últimas noites" className="cartao overflow-hidden">
      <div className="px-4 pt-3.5 pb-1.5">
        <TituloComAtalho titulo="Últimas noites" atalho="Ver todas" para="/historico" />
      </div>
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {fechamentos.map((f) => (
          <li key={f.id}>
            <LinhaNoite data={f.data} turno={f.turno} fechamento={f} relatorio={relatorios.find((r) => r.data === f.data && r.turno === f.turno)} />
          </li>
        ))}
      </ul>
    </section>
  )
}
