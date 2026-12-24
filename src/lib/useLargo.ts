import { useSyncExternalStore } from 'react'

/** Mesma largura do "lg:" do Tailwind: daqui para cima aparecem o menu lateral e as telas em duas colunas. */
const consulta = () => (typeof window === 'undefined' ? undefined : window.matchMedia?.('(min-width: 1024px)'))

function assinar(avisar: () => void) {
  const c = consulta()
  c?.addEventListener?.('change', avisar)
  return () => c?.removeEventListener?.('change', avisar)
}

/** true = tela larga (computador). */
export function useLargo(): boolean {
  return useSyncExternalStore(
    assinar,
    () => consulta()?.matches ?? false,
    () => false,
  )
}
