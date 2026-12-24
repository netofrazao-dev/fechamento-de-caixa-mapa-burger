import { useEffect, useRef, type ReactNode } from 'react'

/** Janela por cima da tela, para uma pergunta que não pode passar batida. Tocar fora ou Esc = desistir. */
export default function Janela({ titulo, onFechar, children }: { titulo: string; onFechar: () => void; children: ReactNode }) {
  const janela = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = janela.current
    if (!d || d.open) return
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '') // iPhone antigo: abre do mesmo jeito
  }, [])
  return (
    <dialog
      ref={janela}
      aria-label={titulo}
      onCancel={(e) => {
        e.preventDefault()
        onFechar()
      }}
      onClick={(e) => e.target === e.currentTarget && onFechar()}
      className="surgir m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 text-gray-900 shadow-xl ring-1 ring-black/5 backdrop:bg-black/50 dark:bg-gray-900 dark:text-gray-100 dark:ring-white/10"
    >
      <div className="space-y-4 p-5">
        <h2 className="text-lg font-extrabold tracking-tight">{titulo}</h2>
        {children}
      </div>
    </dialog>
  )
}
