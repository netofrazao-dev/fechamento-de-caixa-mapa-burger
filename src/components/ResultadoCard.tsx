import { useState } from 'react'
import { Minus, Plus, Scale, SlidersHorizontal } from 'lucide-react'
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

/** O contado contra o sistema: o que digitar, a comparação e o resultado. Observação e ajuste só quando precisa. */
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
  const [abriuObs, setAbriuObs] = useState(false)
  const [abriuAjuste, setAbriuAjuste] = useState(false)
  const temAjuste = Boolean(ajuste.tipo && ajuste.valor > 0)
  /** Nada preenchido: zero com zero "fecharia", mas ainda não quer dizer nada. */
  const vazio = resultado.totalCaixa === 0 && resultado.totalSistema === 0 && !temAjuste
  const mostrarAjuste = abriuAjuste || ajuste.tipo !== null
  const mostrarObs = abriuObs || Boolean(observacoes) || ajuste.tipo !== null
  const faltaObs = temAjuste && !observacoes.trim()
  const extra = 'inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-[13px] botao-secundario'

  return (
    <section className="cartao space-y-4 p-4">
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
        <div className={`col-span-2 rounded-xl border-2 px-4 py-3 ${faltaSistema || vazio ? FALTA_SISTEMA.cor : STATUS_COLOR[resultado.status]}`} aria-live="polite">
          {faltaSistema || vazio ? (
            <p className="text-sm font-semibold">{vazio ? 'Aqui aparece se o caixa fechou, sobrou ou faltou.' : FALTA_SISTEMA.texto}</p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="text-base font-extrabold tracking-wide">{STATUS_LABEL[resultado.status]}</span>
                {resultado.status !== 'fechou' && (
                  <span className="text-lg font-extrabold tabular-nums">{formatarMoeda(Math.abs(resultado.diferencaFinal))}</span>
                )}
              </div>
              {temAjuste && <p className="mt-0.5 text-xs font-medium">Diferença antes do ajuste: {formatarMoeda(resultado.diferencaOriginal)}</p>}
            </>
          )}
        </div>
      </div>

      {mostrarAjuste && (
        <div role="group" aria-label="Ajuste manual" className="space-y-2.5 border-t border-gray-100 pt-3.5 dark:border-gray-800">
          <div>
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Ajuste manual</p>
            <p className="text-xs text-gray-600 dark:text-gray-300">Só para corrigir algo que você sabe explicar (ex.: troco convertido em PIX). Pede uma observação.</p>
          </div>
          <div className="flex gap-2">
            {(
              [
                ['adicionar', 'Adicionar', Plus, 'bg-green-700 text-white shadow-sm'],
                ['remover', 'Remover', Minus, 'bg-red-700 text-white shadow-sm'],
              ] as const
            ).map(([tipo, texto, Icone, cor]) => (
              <button
                key={tipo}
                type="button"
                aria-pressed={ajuste.tipo === tipo}
                onClick={() => {
                  setAbriuAjuste(true)
                  onAjusteChange({ ...ajuste, tipo: ajuste.tipo === tipo ? null : tipo })
                }}
                className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors ${
                  ajuste.tipo === tipo ? cor : 'bg-gray-100 text-gray-800 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700'
                }`}
              >
                <Icone size={15} aria-hidden /> {texto}
              </button>
            ))}
          </div>
          {ajuste.tipo && <CampoMoeda label="Valor do ajuste" value={ajuste.valor} onChange={(v) => onAjusteChange({ ...ajuste, valor: v })} somavel={false} />}
        </div>
      )}

      {mostrarObs && (
        <label className="flex flex-col gap-1 border-t border-gray-100 pt-3.5 dark:border-gray-800">
          <span className="text-[13px] font-medium text-gray-600 dark:text-gray-300">
            Observações{temAjuste && <span className="text-red-700 dark:text-red-400"> (obrigatória por causa do ajuste)</span>}
          </span>
          <textarea
            autoFocus={abriuObs && !observacoes}
            maxLength={2000}
            aria-invalid={faltaObs}
            className={`campo ${faltaObs ? 'border-red-500! dark:border-red-700!' : ''}`}
            rows={3}
            placeholder="Explique diferenças, ajustes ou algo fora do normal no dia."
            value={observacoes}
            onChange={(e) => onObservacoesChange(e.target.value)}
          />
        </label>
      )}

      {(!mostrarObs || !mostrarAjuste) && (
        <div className="flex flex-wrap gap-2">
          {!mostrarObs && (
            <button type="button" onClick={() => setAbriuObs(true)} className={extra}>
              <Plus size={15} aria-hidden /> Observação
            </button>
          )}
          {!mostrarAjuste && (
            <button type="button" onClick={() => setAbriuAjuste(true)} className={extra}>
              <SlidersHorizontal size={15} aria-hidden /> Ajuste manual
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function Comparativo({ titulo, valor, detalhe }: { titulo: string; valor: number; detalhe: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
      <span className="titulo-bloco block">{titulo}</span>
      <span className="block text-lg font-bold tabular-nums text-gray-900 dark:text-gray-50">{formatarMoeda(valor)}</span>
      <span className="block text-xs leading-snug text-gray-600 dark:text-gray-300">{detalhe}</span>
    </div>
  )
}
