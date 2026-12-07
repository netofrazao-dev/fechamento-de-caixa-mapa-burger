import type { Turno } from '../types/fechamento'
import type { Papel } from './auth'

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
