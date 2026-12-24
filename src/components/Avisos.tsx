import { forwardRef, useState, type ReactNode } from 'react'
import { AlertCircle, AlertTriangle, Trash2 } from 'lucide-react'

/** Caixa vermelha de erro (com botão "Tentar de novo" quando dá pra repetir a busca). */
export function CaixaErro({ children, onTentarDeNovo }: { children: ReactNode; onTentarDeNovo?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 px-4 py-3 text-sm text-red-800 dark:text-red-300">
      <AlertCircle size={17} className="shrink-0 mt-0.5" aria-hidden />
      <div className="space-y-2 min-w-0">
        <div>{children}</div>
        {onTentarDeNovo && (
          <button type="button" onClick={onTentarDeNovo} className="font-semibold underline">
            Tentar de novo
          </button>
        )}
      </div>
    </div>
  )
}

/** Avisos que pedem confirmação antes de salvar. */
export const PainelAvisos = forwardRef<
  HTMLDivElement,
  { avisos: string[]; onCorrigir: () => void; onConfirmar: () => void; ocupado?: boolean; textoConfirmar?: string }
>(function PainelAvisos({ avisos, onCorrigir, onConfirmar, ocupado, textoConfirmar = 'Está certo, salvar' }, ref) {
  return (
    <div
      ref={ref}
      role="alertdialog"
      aria-label="Confira antes de salvar"
      className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-3 scroll-mb-40"
    >
      <div className="flex items-center gap-2 font-semibold text-sm text-amber-900 dark:text-amber-200">
        <AlertTriangle size={16} /> Confira antes de salvar
      </div>
      <ul className="list-disc pl-5 space-y-1 text-sm text-amber-900 dark:text-amber-200">
        {avisos.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCorrigir}
          className="min-h-11 flex-1 rounded-xl bg-white text-sm font-semibold text-gray-800 shadow-sm hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700"
        >
          Corrigir
        </button>
        <button
          type="button"
          disabled={ocupado}
          onClick={onConfirmar}
          className="botao-primario min-h-11 flex-1 text-sm"
        >
          {textoConfirmar}
        </button>
      </div>
    </div>
  )
})

/**
 * Botão "Excluir" que pede confirmação na própria tela
 * (em vez da janelinha do navegador, fácil de confirmar sem querer).
 */
export function BotaoExcluir({
  descricao,
  onExcluir,
  rotulo = 'Excluir',
}: {
  descricao: string
  onExcluir: () => Promise<void>
  rotulo?: string
}) {
  const [confirmando, setConfirmando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function executar() {
    setOcupado(true)
    setErro(null)
    try {
      await onExcluir()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui excluir.')
      setOcupado(false)
    }
  }

  if (!confirmando) {
    return (
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        className="-mx-2 flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-gray-600 hover:text-red-700 dark:text-gray-300 dark:hover:text-red-400"
      >
        <Trash2 size={15} aria-hidden /> {rotulo}
      </button>
    )
  }
  return (
    <div role="group" aria-label={rotulo} className="surgir w-full space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900/70 dark:bg-red-950/30">
      <p className="text-sm font-medium text-red-900 dark:text-red-200">{descricao}</p>
      {erro && <p className="text-sm font-semibold text-red-800 dark:text-red-300">{erro}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setConfirmando(false)}
          className="min-h-11 flex-1 rounded-xl bg-white text-sm font-semibold text-gray-800 shadow-sm hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700"
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={ocupado}
          onClick={executar}
          className="botao-perigo min-h-11 flex-1 text-sm"
        >
          {ocupado ? 'Excluindo...' : 'Sim, excluir'}
        </button>
      </div>
    </div>
  )
}
