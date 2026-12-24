import type { KeyboardEvent } from 'react'

const CAMPOS = 'input:not([type=file]):not([type=date]):not([disabled]), select:not([disabled]), textarea:not([disabled])'

/**
 * Enter (ou "próximo", no teclado do celular) passa para o campo seguinte da tela.
 * Coloque no onKeyDown do bloco que tem os campos.
 */
export function enterVaiParaOProximo(e: KeyboardEvent<HTMLElement>): void {
  const atual = e.target
  if (e.key !== 'Enter' || e.defaultPrevented || !(atual instanceof HTMLInputElement) || atual.type === 'file') return
  // Só os que estão aparecendo (as seções fechadas e as outras abas ficam de fora).
  const campos = [...e.currentTarget.querySelectorAll<HTMLElement>(CAMPOS)].filter((x) => x.offsetParent !== null)
  const proximo = campos[campos.indexOf(atual) + 1]
  if (!proximo || !campos.includes(atual)) return
  e.preventDefault()
  proximo.focus()
}
