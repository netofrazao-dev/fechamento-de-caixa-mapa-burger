import type { Turno } from '../types/fechamento'
import type { Papel } from './auth'
import { dataLocal, hojeLocal } from './datas'

/**
 * Turno em que a loja funciona: hoje só a noite (a manhã fechou por tempo
 * indeterminado). Tudo que é novo nasce neste turno; o que foi feito na manhã
 * continua no histórico e nos resumos, com o selo "Manhã".
 */
export const TURNO_PADRAO: Turno = 'noite'

/** "da manhã" / "da noite" (títulos: "Fechamento da noite"). */
export const DO_TURNO: Record<Turno, string> = { manha: 'da manhã', noite: 'da noite' }

/** Turno de um formulário novo: sempre a noite, a não ser que o dono abra um dia antigo da manhã (?turno=manha). */
export function turnoDoFormulario(papel: Papel | null, doLink: string | null): Turno {
  return papel !== 'noite' && doLink === 'manha' ? 'manha' : TURNO_PADRAO
}

/** Pedaço de link com o turno (vazio na noite, que é o padrão). */
export function parametroTurno(turno: Turno, separador: '?' | '&' = '&'): string {
  return turno === TURNO_PADRAO ? '' : `${separador}turno=${turno}`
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

/** "Hoje" para a loja: na madrugada ainda é o dia em que a noite começou. */
export function hojeDaLoja(): string {
  return diaDoTurno(TURNO_PADRAO)
}

/** Mês (YYYY-MM) em que a loja está: na madrugada do dia 1º ainda é o mês anterior. */
export function mesDaLoja(): string {
  return hojeDaLoja().slice(0, 7)
}

/** true na madrugada, quando a noite em andamento é a do dia anterior. */
export function noitePassouDaMeiaNoite(): boolean {
  return diaDoTurno('noite') !== hojeLocal()
}

export function saudacao(agora: Date = new Date()): string {
  const h = agora.getHours()
  if (h < HORA_FIM_DA_NOITE) return 'Boa noite'
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}
