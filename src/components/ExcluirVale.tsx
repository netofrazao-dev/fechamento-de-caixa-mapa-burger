import { useRef, useState } from 'react'
import { formatarMoeda } from '../lib/calculations'
import { formatarDiaMes } from '../lib/datas'
import { excluirVale, mensagemDeErro } from '../lib/valeService'
import type { Vale } from '../types/fechamento'

const MOTIVOS = ['Lançado em dobro', 'Valor errado', 'Pessoa errada']

/** Pergunta por que excluir o vale (um toque nos motivos de sempre ou escreve) e exclui. Dá para restaurar depois. */
export default function ExcluirVale({ vale, onExcluido, onCancelar }: { vale: Vale; onExcluido: (v: Vale) => void; onCancelar: () => void }) {
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  // Trava contra toque duplo (o estado do React só atualiza no próximo render).
  const travado = useRef(false)

  async function excluir() {
    if (travado.current) return
    if (!motivo.trim()) {
      setErro('Escreva o motivo da exclusão (ex.: lançado em dobro, valor errado).')
      return
    }
    travado.current = true
    setOcupado(true)
    setErro(null)
    try {
      onExcluido(await excluirVale(vale.id, motivo))
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não consegui excluir o vale.'))
      setOcupado(false)
    } finally {
      travado.current = false
    }
  }

  return (
    <div className="surgir space-y-2.5 rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-900/70 dark:bg-red-950/30">
      <p className="text-sm text-red-900 dark:text-red-200">
        <strong>
          Excluir o vale de {formatarMoeda(vale.valor)} de {vale.funcionario} ({formatarDiaMes(vale.data)})?
        </strong>{' '}
        Ele sai do total, mas fica guardado e pode ser restaurado.
      </p>
      <div role="group" aria-label="Motivos mais comuns" className="flex flex-wrap gap-1.5">
        {MOTIVOS.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={motivo === m}
            onClick={() => setMotivo(m)}
            className={`min-h-9 rounded-full px-3 text-[13px] font-semibold transition-colors ${
              motivo === m ? 'bg-red-900 text-white dark:bg-red-200 dark:text-red-950' : 'bg-white text-gray-800 shadow-sm hover:bg-gray-50 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            {m}
          </button>
        ))}
      </div>
      <input
        maxLength={300}
        placeholder="Motivo (obrigatório)"
        aria-label={`Motivo para excluir o vale de ${vale.funcionario}`}
        className="campo"
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          void excluir()
        }}
      />
      {erro && (
        <p role="alert" className="text-sm font-semibold text-red-800 dark:text-red-300">
          {erro}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onCancelar} className="min-h-10 flex-1 rounded-xl bg-white text-sm font-semibold text-gray-800 shadow-sm dark:bg-gray-800 dark:text-gray-100">
          Cancelar
        </button>
        <button type="button" disabled={ocupado} onClick={excluir} className="botao-perigo min-h-10 flex-1 text-sm">
          {ocupado ? 'Excluindo...' : 'Excluir'}
        </button>
      </div>
    </div>
  )
}
