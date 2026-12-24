import type { Turno } from '../types/fechamento'
import { diaDoTurno, HORA_FIM_DA_NOITE, noitePassouDaMeiaNoite } from '../lib/turno'
import { formatarDataBr } from '../lib/datas'

/** Na madrugada, explica por que a data da noite é a do dia anterior. */
export default function NotaMadrugada({ turno, data }: { turno: Turno; data: string }) {
  if (turno !== 'noite' || !noitePassouDaMeiaNoite() || data !== diaDoTurno('noite')) return null
  return (
    <p className="text-[13px] text-gray-600 dark:text-gray-300">
      Já passou da meia-noite: até as {HORA_FIM_DA_NOITE}h vale a noite que começou em {formatarDataBr(data)}.
    </p>
  )
}
