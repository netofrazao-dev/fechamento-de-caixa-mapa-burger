import { Moon, Sun } from 'lucide-react'
import type { Turno } from '../types/fechamento'
import { diaDoTurno, HORA_FIM_DA_NOITE, noitePassouDaMeiaNoite } from '../lib/turno'
import { formatarDataBr } from '../lib/datas'

const OPCOES: { turno: Turno; nome: string; icone: typeof Sun }[] = [
  { turno: 'manha', nome: 'Manhã', icone: Sun },
  { turno: 'noite', nome: 'Noite', icone: Moon },
]

/**
 * Turno do fechamento/relatório. O dono troca entre Manhã e Noite;
 * editando (ou no login da noite) aparece só o selo do turno.
 */
export default function EscolhaTurno({ turno, fixo, onTrocar }: { turno: Turno; fixo: boolean; onTrocar: (t: Turno) => void }) {
  if (fixo) {
    const Icone = turno === 'noite' ? Moon : Sun
    return (
      <p className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 dark:bg-gray-800 px-3 py-1 text-xs font-bold text-gray-700 dark:text-gray-200">
        <Icone size={14} aria-hidden /> Turno da {turno === 'noite' ? 'noite' : 'manhã'}
      </p>
    )
  }
  return (
    <div role="radiogroup" aria-label="Turno" className="grid grid-cols-2 gap-1 rounded-xl bg-gray-100 dark:bg-gray-800 p-1">
      {OPCOES.map(({ turno: t, nome, icone: Icone }) => {
        const ativo = t === turno
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => !ativo && onTrocar(t)}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition-colors ${
              ativo
                ? 'bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-50 shadow-sm'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100'
            }`}
          >
            <Icone size={16} aria-hidden /> {nome}
          </button>
        )
      })}
    </div>
  )
}

/** Na madrugada, explica por que a data da noite é a do dia anterior. */
export function NotaMadrugada({ turno, data }: { turno: Turno; data: string }) {
  if (turno !== 'noite' || !noitePassouDaMeiaNoite() || data !== diaDoTurno('noite')) return null
  return (
    <p className="text-[11px] text-gray-500 dark:text-gray-400">
      Já passou da meia-noite: até as {HORA_FIM_DA_NOITE}h vale a noite que começou em {formatarDataBr(data)}.
    </p>
  )
}
