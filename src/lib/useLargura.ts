import { useEffect, useRef, useState, type RefObject } from 'react'

/** Largura do elemento na tela, em pixels (0 até medir). Com ela o gráfico é desenhado no tamanho certo, e a letra não encolhe. */
export function useLargura<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [largura, setLargura] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const observador = new ResizeObserver(([medida]) => setLargura(Math.floor(medida.contentRect.width)))
    observador.observe(ref.current)
    return () => observador.disconnect()
  }, [])
  return [ref, largura]
}
