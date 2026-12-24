import { useEffect, useState } from 'react'
import type { EstadoSincronia } from './sincronia'

/** Por quanto tempo o rodapé diz o que acabou de chegar. */
const MOSTRAR_CHEGOU_MS = 8000

/** As partes que acabaram de chegar do outro aparelho (some sozinho depois de uns segundos). */
export function useChegou(...estados: EstadoSincronia[]): string[] {
  const ultima = Math.max(0, ...estados.map((e) => e.chegou?.em ?? 0))
  const [vista, setVista] = useState(0)
  useEffect(() => {
    if (!ultima) return
    const t = setTimeout(() => setVista(ultima), MOSTRAR_CHEGOU_MS)
    return () => clearTimeout(t)
  }, [ultima])
  return [...new Set(estados.flatMap((e) => (e.chegou && e.chegou.em > vista ? e.chegou.campos : [])))]
}
