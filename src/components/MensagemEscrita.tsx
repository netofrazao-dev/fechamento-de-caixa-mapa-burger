import { useEffect, useRef, type ReactNode } from 'react'
import { Copy, MessageSquareText } from 'lucide-react'
import type { SituacaoCopia } from '../lib/useCopia'
import Secao from './Secao'
import { Aviso } from './ui'

/**
 * O relatório escrito (lib/mensagemWhatsApp.ts), que se copia e cola no WhatsApp além do PDF: o botão,
 * o aviso de como ficou a cópia e a parte da tela que mostra a mensagem.
 */

export function BotaoCopiar({ copia, disabled, onClick, className }: { copia: SituacaoCopia; disabled?: boolean; onClick: () => void; className: string }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} title="O relatório escrito, para colar no WhatsApp" className={`botao-secundario ${className}`}>
      <Copy size={16} className="shrink-0" aria-hidden /> {copia === 'copiada' || copia === 'mudou' ? 'Copiar de novo' : 'Copiar mensagem'}
    </button>
  )
}

const AVISOS: Record<NonNullable<SituacaoCopia>, [texto: string, cor: string]> = {
  copiada: ['Mensagem copiada: agora é só colar no WhatsApp.', 'font-semibold text-green-700 dark:text-green-400'],
  mudou: ['A mensagem mudou depois de copiar: copie de novo.', 'font-semibold text-amber-800 dark:text-amber-300'],
  falhou: ['Não deu para copiar: copie do texto aqui em cima.', 'font-semibold text-amber-800 dark:text-amber-300'],
}

/** Uma linha embaixo dos botões: como ficou a cópia ou, sem nada para dizer dela, `children`. */
export function AvisoCopia({ copia, salvando, children }: { copia: SituacaoCopia; salvando: boolean; children?: ReactNode }) {
  const [texto, cor] = copia ? AVISOS[copia] : [children, 'text-gray-600 dark:text-gray-300']
  return (
    <p role="status" className={`text-center text-xs empty:hidden ${cor}`}>
      {/* Quem sai para o WhatsApp antes de terminar pode deixar sem salvar. */}
      {salvando && copia === 'copiada' ? 'Mensagem copiada. Espere terminar de salvar.' : texto}
    </p>
  )
}

/** Como a mensagem fica no WhatsApp. Se o navegador não deixou copiar, já abre com o texto para copiar na mão. */
export default function MensagemEscrita({ texto, copia }: { texto: string; copia: SituacaoCopia }) {
  const falhou = copia === 'falhou'
  const aqui = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (falhou) aqui.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [falhou])
  return (
    <div ref={aqui}>
      <Secao
        key={String(falhou)}
        defaultAberto={falhou}
        titulo="Mensagem para o WhatsApp"
        icone={MessageSquareText}
        preenchido={false}
        resumo="Toque para ver como fica."
        ajuda={falhou ? undefined : 'O relatório escrito, para mandar além do PDF: toque em Copiar mensagem e cole no WhatsApp.'}
      >
        {falhou ? (
          <>
            <Aviso tom="atencao">Este navegador não deixou copiar sozinho. Toque no texto, escolha Copiar e cole no WhatsApp.</Aviso>
            <textarea readOnly rows={14} aria-label="Mensagem para copiar" value={texto} onFocus={(e) => e.currentTarget.select()} className="campo" />
          </>
        ) : (
          <div className="rounded-xl bg-gray-50 p-3.5 text-sm break-words whitespace-pre-wrap text-gray-800 dark:bg-gray-800/60 dark:text-gray-100">
            {texto.split(/\*([^*\n]+)\*/).map((parte, i) => (i % 2 ? <strong key={i}>{parte}</strong> : parte))}
          </div>
        )}
      </Secao>
    </div>
  )
}
