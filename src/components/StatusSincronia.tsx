import { AlertTriangle, CheckCircle2, CloudOff, History, Smartphone, X } from 'lucide-react'
import type { EstadoSincronia } from '../lib/sincronia'
import { formatarHoraRascunho } from '../lib/draft'
import { useChegou } from '../lib/useChegou'

interface AvisosProps {
  estado: EstadoSincronia
  /** "relatório" ou "fechamento". */
  nome: string
  /** Sem isso, não mostra o rascunho restaurado (a tela avisa do jeito dela). */
  onDescartar?: () => void
}

/** Avisos do topo do formulário: alterações deste aparelho restauradas e registro excluído em outro aparelho. */
export function AvisosSincronia({ estado, nome, onDescartar }: AvisosProps) {
  return (
    <>
      {estado.excluido && (
        <div role="alert" className="flex gap-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 px-4 py-3 text-sm text-red-800 dark:text-red-300">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <span>
            Este {nome} foi excluído em outro aparelho. Se você salvar, ele é criado de novo com o que está na tela.
          </span>
        </div>
      )}

      {onDescartar && estado.restaurado && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          <span className="flex items-center gap-1.5">
            <History size={14} className="shrink-0" />
            Rascunho restaurado (salvo {formatarHoraRascunho(estado.restaurado.salvoEm)}) — continue de onde parou.
          </span>
          <button type="button" onClick={onDescartar} className="shrink-0 font-semibold underline">
            Descartar
          </button>
        </div>
      )}
    </>
  )
}

/** "Chegou do outro aparelho: Estoque". Fica no rodapé: não empurra a tela de quem está digitando. */
export function LinhaChegou({ campos }: { campos: string[] }) {
  return (
    <p role="status" aria-label="Chegou do outro aparelho" className="flex min-h-4 items-center gap-1.5 text-[11px] text-sky-900 dark:text-sky-300">
      <Smartphone size={12} className="shrink-0" aria-hidden />
      <span className="truncate">
        <strong>Chegou do outro aparelho:</strong> {campos.join(', ')}
      </span>
    </p>
  )
}

/** A mesma coisa mudada nos dois aparelhos: fica no rodapé até a pessoa fechar. */
export function AvisoConflitos({ sincs }: { sincs: { estado: EstadoSincronia; limparAviso: () => void }[] }) {
  const conflitos = [...new Set(sincs.flatMap((s) => s.estado.chegou?.conflitos ?? []))]
  if (conflitos.length === 0) return null
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
      <AlertTriangle size={14} className="mt-px shrink-0" aria-hidden />
      <p className="min-w-0 flex-1">
        <strong>Mudado nos dois aparelhos ao mesmo tempo.</strong> Ficou o que está aqui, confira: {conflitos.join(', ')}.
      </p>
      <button type="button" onClick={() => sincs.forEach((s) => s.limparAviso())} aria-label="Fechar aviso" className="-m-1.5 shrink-0 p-1.5">
        <X size={15} />
      </button>
    </div>
  )
}

/** Linha curta no rodapé: salvo, ainda não salvo (mas já no outro aparelho) ou sem internet. */
export function LinhaSincronia({ estado }: { estado: EstadoSincronia }) {
  const chegou = useChegou(estado)
  if (!estado.pronto) return null
  if (!estado.online) {
    return (
      <p className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400" role="status">
        <CloudOff size={12} className="shrink-0" /> Sem internet · o que você preencher fica guardado neste aparelho
      </p>
    )
  }
  if (chegou.length > 0) return <LinhaChegou campos={chegou} />
  if (estado.pendente) {
    return (
      <p className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400" role="status">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
        {estado.enviando ? 'Enviando para o outro aparelho...' : 'Ainda não salvo · o outro aparelho já vê o que você preencheu'}
      </p>
    )
  }
  if (estado.banco) {
    return (
      <p className="flex items-center gap-1.5 text-[11px] text-green-700 dark:text-green-400" role="status">
        <CheckCircle2 size={12} className="shrink-0" /> Tudo salvo
      </p>
    )
  }
  return null
}
