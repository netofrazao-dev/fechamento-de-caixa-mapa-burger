import type { Turno } from '../types/fechamento'
import type { Papel } from './auth'
import { dataLocal, hojeLocal } from './datas'

/** "Manhã" / "Noite". */
export const NOME_TURNO: Record<Turno, string> = { manha: 'Manhã', noite: 'Noite' }

/**
 * Turno de um formulário novo: o login da noite só trabalha na noite;
 * o dono escolhe pelo link (?turno=noite), e o padrão é a manhã.
 */
export function turnoDoFormulario(papel: Papel | null, doLink: string | null): Turno {
  if (papel === 'noite') return 'noite'
  return doLink === 'noite' ? 'noite' : 'manha'
}

/** Pedaço de link com o turno (vazio na manhã, que é o padrão). */
export function parametroTurno(turno: Turno, separador: '?' | '&' = '&'): string {
  return turno === 'noite' ? `${separador}turno=noite` : ''
}

/** Até esta hora da madrugada, a noite ainda é a que começou no dia anterior. */
export const HORA_FIM_DA_NOITE = 5

/**
 * Dia em que o turno está trabalhando agora. A noite passa da meia-noite:
 * às 00h20 do dia 4, o caixa que está sendo fechado é o da noite do dia 3.
 * A manhã segue sempre o calendário.
 */
export function diaDoTurno(turno: Turno, agora: Date = new Date()): string {
  if (turno !== 'noite' || agora.getHours() >= HORA_FIM_DA_NOITE) return dataLocal(agora)
  return dataLocal(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1))
}

/** true na madrugada, quando a noite em andamento é a do dia anterior. */
export function noitePassouDaMeiaNoite(): boolean {
  return diaDoTurno('noite') !== hojeLocal()
}

/** Dia ao trocar de turno no formulário: o mesmo, a não ser que esse turno ainda não tenha chegado nele. */
export function diaAoTrocarTurno(dia: string, turno: Turno): string {
  const atual = diaDoTurno(turno)
  return dia > atual ? atual : dia
}
