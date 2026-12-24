import type { ReactNode } from 'react'
import { diaDaSemana } from '../lib/datas'
import type { EstadoSincronia } from '../lib/sincronia'
import { diaDoTurno } from '../lib/turno'
import type { Turno } from '../types/fechamento'
import NotaMadrugada from './NotaMadrugada'
import { AvisoConflitos, LinhaSincronia } from './StatusSincronia'
import { SeloManha } from './ui'

/**
 * Peças dos formulários abertos sozinhos: a correção de um fechamento ou relatório salvo e os dias
 * antigos da manhã. (A noite de hoje tem a tela dela, com as duas partes juntas.)
 */

/** O dia do formulário, com o dia da semana do lado. */
export function CampoDia({ rotulo, turno, data, onChange }: { rotulo: string; turno: Turno; data: string; onChange: (data: string) => void }) {
  return (
    <>
      <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
        <label className="space-y-1">
          <span className="block text-[13px] font-medium text-gray-600 dark:text-gray-300">{rotulo}</span>
          <input type="date" required max={diaDoTurno(turno)} className="campo w-auto! font-medium" value={data} onChange={(e) => onChange(e.target.value)} />
        </label>
        <span className="flex min-h-11 items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          {diaDaSemana(data)}
          {turno === 'manha' && <SeloManha />}
        </span>
      </div>
      <NotaMadrugada turno={turno} data={data} />
    </>
  )
}

/** Botões presos embaixo, com a linha que diz se está tudo salvo. */
export function RodapeFormulario({ sinc, children }: { sinc: { estado: EstadoSincronia; limparAviso: () => void }; children: ReactNode }) {
  return (
    <div className="rodape-fixo py-3">
      <div className="mx-auto max-w-2xl space-y-2 px-4 lg:max-w-3xl lg:px-8">
        <AvisoConflitos sincs={[sinc]} />
        <div className="px-1 empty:hidden">
          <LinhaSincronia estado={sinc.estado} />
        </div>
        {children}
      </div>
    </div>
  )
}
