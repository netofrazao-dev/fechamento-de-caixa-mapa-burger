import { useSyncExternalStore } from 'react'

const consulta = () => (typeof window === 'undefined' ? undefined : window.matchMedia?.('(pointer: coarse)'))

function assinar(avisar: () => void) {
  const c = consulta()
  c?.addEventListener?.('change', avisar)
  return () => c?.removeEventListener?.('change', avisar)
}

/** true = aparelho usado com o dedo (celular ou tablet); false = computador com mouse. */
export function useToque(): boolean {
  return useSyncExternalStore(
    assinar,
    () => consulta()?.matches ?? false,
    () => false,
  )
}
