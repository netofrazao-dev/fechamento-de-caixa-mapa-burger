import { useState } from 'react'
import { Minus, Plus, Scale } from 'lucide-react'
import type { Ajuste, ResultadoCalculado } from '../types/fechamento'
import { FALTA_SISTEMA, formatarMoeda, STATUS_COLOR, STATUS_LABEL } from '../lib/calculations'
import CampoMoeda from './CampoMoeda'
import { CabecalhoBloco } from './ui'

interface Props {
  resultado: ResultadoCalculado
  totalLCSistema: number
  onTotalLCSistemaChange: (v: number) => void
  ajuste: Ajuste
  onAjusteChange: (a: Ajuste) => void
  observacoes: string
  onObservacoesChange: (v: string) => void
  /** O total do sistema ainda não foi preenchido: diz o que falta, em vez de "sobrou" o caixa inteiro. */
  faltaSistema?: boolean
}

export default function ResultadoCard({
  resultado,
  totalLCSistema,
  onTotalLCSistemaChange,
  ajuste,
  onAjusteChange,
  observacoes,
  onObservacoesChange,
  faltaSistema = false,
}: Props) {
  const [mostrarObs, setMostrarObs] = useState(false)
  const obsObrigatoria = Boolean(ajuste.tipo && ajuste.valor > 0)
  const temAjuste = obsObrigatoria

  return (
    <section className="cartao p-4 space-y-4">
      <CabecalhoBloco icone={Scale} titulo="3. Conferência com o sistema" subtitulo="O que foi contado no caixa comparado com o que o sistema diz." />

      <CampoMoeda
        label="Total LC Sistema"
        value={totalLCSistema}
        onChange={onTotalLCSistemaChange}
        somavel={false}
        helper="O total que aparece no computador do LC."
      />

      <div className="grid grid-cols-2 gap-2">
        <Comparativo titulo="Caixa" valor={resultado.totalCaixa} detalhe={`LC ${formatarMoeda(resultado.totalLC)} + Brendi ${formatarMoeda(resultado.totalBrendi)}`} />
        <Comparativo titulo="Sistema" valor={resultado.totalSistema} detalhe="LC Sistema + Brendi + dinheiro Brendi" />
      </div>

      <div className="space-y-2 border-t border-gray-100 dark:border-gray-800 pt-3">
        <span className="text-[13px] font-semibold text-gray-700 dark:text-gray-200">Ajuste manual (opcional)</span>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 -mt-1">
          Só para corrigir algo que você sabe explicar (ex.: troco convertido em PIX). Exige observação.
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            aria-pressed={ajuste.tipo === 'adicionar'}
            onClick={() => onAjusteChange({ ...ajuste, tipo: ajuste.tipo === 'adicionar' ? null : 'adicionar' })}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-colors ${
              ajuste.tipo === 'adicionar' ? 'bg-green-700 text-white shadow-sm' : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
            }`}
          >
            <Plus size={14} /> Adicionar
          </button>
          <button
            type="button"
            aria-pressed={ajuste.tipo === 'remover'}
            onClick={() => onAjusteChange({ ...ajuste, tipo: ajuste.tipo === 'remover' ? null : 'remover' })}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-colors ${
              ajuste.tipo === 'remover' ? 'bg-red-700 text-white shadow-sm' : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
            }`}
          >
            <Minus size={14} /> Remover
          </button>
        </div>
        {ajuste.tipo && (
          <CampoMoeda
            label="Valor do ajuste"
            value={ajuste.valor}
            onChange={(v) => onAjusteChange({ ...ajuste, valor: v })}
            somavel={false}
          />
        )}
      </div>

      {(ajuste.tipo || observacoes || mostrarObs) && (
        <label className="flex flex-col gap-1 border-t border-gray-100 dark:border-gray-800 pt-3">
          <span className="text-[13px] font-medium text-gray-600 dark:text-gray-300">
            Observações{obsObrigatoria && <span className="text-red-600 dark:text-red-400"> (obrigatória por causa do ajuste)</span>}
          </span>
          <textarea
            autoFocus={mostrarObs && !observacoes}
            maxLength={2000}
            aria-invalid={obsObrigatoria && !observacoes.trim()}
            className={`rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-marca-500 dark:focus:border-marca-500 ${
              obsObrigatoria && !observacoes.trim() ? 'border-red-400 dark:border-red-700' : 'border-gray-300 dark:border-gray-600'
            }`}
            rows={3}
            placeholder="Explique diferenças, ajustes ou algo fora do normal no dia."
            value={observacoes}
            onChange={(e) => onObservacoesChange(e.target.value)}
          />
        </label>
      )}
      {!ajuste.tipo && !observacoes && !mostrarObs && (
        <button
          type="button"
          onClick={() => setMostrarObs(true)}
          className="text-sm font-medium text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:underline"
        >
          + Adicionar observação
        </button>
      )}

      <div
        className={`rounded-2xl border-2 px-4 py-3.5 ${faltaSistema ? FALTA_SISTEMA.cor : STATUS_COLOR[resultado.status]}`}
        aria-live="polite"
      >
        {faltaSistema ? (
          <p className="text-sm font-semibold">{FALTA_SISTEMA.texto}</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="text-base font-extrabold tracking-wide">{STATUS_LABEL[resultado.status]}</span>
              {resultado.status !== 'fechou' && (
                <span className="text-lg font-extrabold tabular-nums">{formatarMoeda(Math.abs(resultado.diferencaFinal))}</span>
              )}
            </div>
            {temAjuste && (
              <p className="text-xs font-medium opacity-90 mt-0.5">
                Diferença antes do ajuste: {formatarMoeda(resultado.diferencaOriginal)}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function Comparativo({ titulo, valor, detalhe }: { titulo: string; valor: number; detalhe: string }) {
  return (
    <div className="rounded-xl bg-gray-50 dark:bg-gray-800/60 p-3 min-w-0">
      <span className="block text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{titulo}</span>
      <span className="block text-lg font-bold tabular-nums text-gray-900 dark:text-gray-50">{formatarMoeda(valor)}</span>
      <span className="block text-[11px] leading-snug text-gray-500 dark:text-gray-400">{detalhe}</span>
    </div>
  )
}
