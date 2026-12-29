import { useEffect, useState, type ReactNode } from 'react'
import { ArrowRight, CheckCircle2, CircleAlert, CloudOff, FileText, Send, Store } from 'lucide-react'
import { podeCompartilharArquivos } from '../lib/arquivos'
import { formatarMoeda, STATUS_LABEL } from '../lib/calculations'
import type { AbaNoite } from '../lib/noite'
import { useChegou } from '../lib/useChegou'
import type { SituacaoCopia } from '../lib/useCopia'
import type { FormFechamento } from '../lib/useFormFechamento'
import type { FormRelatorio } from '../lib/useFormRelatorio'
import type { ResultadoCalculado } from '../types/fechamento'
import type { AcaoNoite } from './EnviarNoite'
import { AvisoCopia, BotaoCopiar } from './MensagemEscrita'
import { AvisoConflitos, LinhaChegou } from './StatusSincronia'

const COR_STATUS = {
  fechou: 'text-green-700 dark:text-green-400',
  sobrou: 'text-blue-700 dark:text-blue-400',
  faltou: 'text-red-700 dark:text-red-400',
} as const

interface Props {
  aba: AbaNoite
  /** Computador: o fechamento e o relatório estão os dois na tela. */
  ladoALado: boolean
  f: FormFechamento
  r: FormRelatorio
  internet: boolean
  semCaixa: boolean
  semRelatorio: boolean
  vazia: boolean
  buscando: boolean
  faltaSistema: boolean
  tudoSalvo: boolean
  /** O que está fazendo agora (salvando, gerando o PDF). */
  etapa: 'salvando' | 'gerando' | null
  /** Deu erro ao salvar enquanto a pessoa estava em outra aba: a explicação está na aba Enviar. */
  naoSalvou: boolean
  /** Só falta a pessoa dizer que está certo. */
  confirmar: AcaoNoite | null
  textoEnviar: string
  jaEnviado: boolean
  /** Como ficou a cópia da mensagem escrita. */
  copia: SituacaoCopia
  /** Ainda está chegando alguma coisa que vai na mensagem. */
  buscandoMensagem: boolean
  onIr: (aba: AbaNoite) => void
  onEnviar: () => void
  onCopiar: () => void
  onCorrigir: () => void
  onConfirmar: (acao: AcaoNoite) => void
}

/** Rodapé da noite: se está guardado, como está o caixa e o próximo passo. */
export default function RodapeNoite(p: Props) {
  const { aba, ladoALado, f, r, semCaixa, etapa, confirmar, onIr } = p
  const enviando = aba === 'enviar'
  return (
    <div className="rodape-fixo space-y-2 py-3 lg:static lg:shrink-0">
      <div className="mx-auto max-w-2xl px-4 empty:hidden lg:max-w-6xl lg:px-8">
        <AvisoConflitos sincs={[f.sinc, r.sinc]} />
      </div>
      <div className="mx-auto max-w-2xl space-y-2 px-4 lg:flex lg:min-h-12 lg:max-w-6xl lg:items-center lg:gap-6 lg:space-y-0 lg:px-8">
        <div className="empty:hidden lg:block! lg:min-w-0 lg:flex-1">
          {!(enviando && confirmar) && (
            <LinhaDaNoite f={f} r={r} internet={p.internet} tudoSalvo={p.tudoSalvo} ocupado={etapa !== null} naoSalvou={p.naoSalvou} />
          )}
        </div>
        {(aba === 'fechamento' || ladoALado) && !semCaixa && (
          <p className="flex items-center justify-between gap-3 px-1 text-xs lg:flex-col lg:items-end lg:gap-0 lg:px-0 lg:text-[13px]">
            <span className="text-gray-600 dark:text-gray-300">
              Caixa {formatarMoeda(f.resultado.totalCaixa)}
              {!p.faltaSistema && <span className="hidden sm:inline"> · Sistema {formatarMoeda(f.resultado.totalSistema)}</span>}
            </span>
            <ResultadoCurto resultado={f.resultado} faltaSistema={p.faltaSistema} />
          </p>
        )}
        <div className={`space-y-2 lg:shrink-0 ${enviando ? 'lg:w-96' : 'lg:w-64 xl:w-80'}`}>
          {enviando ? (
            <Enviar {...p} />
          ) : ladoALado ? (
            <Seguinte onClick={() => onIr('enviar')}>Conferir e enviar</Seguinte>
          ) : aba === 'fechamento' ? (
            p.semRelatorio && !f.jaSalvo ? (
              <Seguinte onClick={() => onIr('relatorio')}>Ir para o relatório</Seguinte>
            ) : (
              <Passos outra="Relatório" icone={<FileText size={16} aria-hidden />} onOutra={() => onIr('relatorio')} onEnviar={() => onIr('enviar')} />
            )
          ) : semCaixa ? (
            <Seguinte onClick={() => onIr('fechamento')}>Ir para o fechamento</Seguinte>
          ) : (
            <Passos outra="Fechamento" icone={<Store size={16} aria-hidden />} onOutra={() => onIr('fechamento')} onEnviar={() => onIr('enviar')} />
          )}
        </div>
      </div>
    </div>
  )
}

const BOTAO = 'flex min-h-12 items-center justify-center gap-2 text-sm'

function Seguinte({ disabled, onClick, children }: { disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={`botao-primario ${BOTAO} w-full`}>
      {children} <ArrowRight size={17} aria-hidden />
    </button>
  )
}

/** Os botões da aba Enviar: começar, confirmar ou entregar (a mensagem escrita e o PDF). */
function Enviar({ vazia, buscando, confirmar, etapa, textoEnviar, jaEnviado, copia, buscandoMensagem, onIr, onEnviar, onCopiar, onCorrigir, onConfirmar }: Props) {
  if (vazia) {
    return (
      <Seguinte disabled={buscando} onClick={() => onIr('fechamento')}>
        Começar pelo fechamento
      </Seguinte>
    )
  }
  if (confirmar) return <EstaCerto acao={confirmar} onCorrigir={onCorrigir} onConfirmar={() => onConfirmar(confirmar)} />
  return (
    <>
      <div className="flex gap-2">
        <BotaoCopiar copia={copia} disabled={etapa !== null || buscandoMensagem} onClick={onCopiar} className={`${BOTAO} flex-1`} />
        <button type="button" disabled={etapa !== null} onClick={onEnviar} className={`${jaEnviado ? 'botao-secundario' : 'botao-primario'} ${BOTAO} flex-1`}>
          <Send size={16} aria-hidden />
          {etapa === 'salvando' ? 'Salvando...' : etapa === 'gerando' ? 'Gerando o PDF...' : textoEnviar}
        </button>
      </div>
      <AvisoCopia copia={copia} salvando={etapa === 'salvando'}>
        {buscandoMensagem
          ? 'Buscando tudo o que vai na mensagem...'
          : podeCompartilharArquivos()
            ? 'Enviar manda o PDF: escolha o WhatsApp na lista.'
            : 'Enviar baixa o PDF, para você anexar no WhatsApp.'}
      </AvisoCopia>
    </>
  )
}

/** A pergunta antes de salvar com algo que parece esquecido (a lista fica no topo da aba). */
function EstaCerto({ acao, onCorrigir, onConfirmar }: { acao: AcaoNoite; onCorrigir: () => void; onConfirmar: () => void }) {
  // Libera depois de um instante: dois toques seguidos em "Salvar e enviar" não confirmam sem ler.
  const [liberado, setLiberado] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setLiberado(true), 700)
    return () => clearTimeout(t)
  }, [])
  return (
    <div role="group" aria-label="Está tudo certo assim?" className="space-y-2">
      <p className="px-1 text-sm font-bold text-gray-900 dark:text-gray-100">Está tudo certo assim?</p>
      <div className="flex gap-2">
        <button type="button" onClick={onCorrigir} className={`botao-secundario ${BOTAO} flex-1`}>
          Vou corrigir
        </button>
        <button type="button" disabled={!liberado} onClick={onConfirmar} className={`botao-primario ${BOTAO} flex-1`}>
          Está certo, {acao}
        </button>
      </div>
    </div>
  )
}

/** "CAIXA FECHOU", "FALTOU DINHEIRO R$ 10,00"... só quando já dá para comparar (com o caixa e o sistema preenchidos). */
function ResultadoCurto({ resultado: { status, diferencaFinal }, faltaSistema }: { resultado: ResultadoCalculado; faltaSistema: boolean }) {
  if (faltaSistema) return <span className="text-right font-semibold text-gray-700 dark:text-gray-200">Falta o Total LC Sistema</span>
  return (
    <span className={`text-right font-bold ${COR_STATUS[status]}`}>
      {STATUS_LABEL[status]}
      {status !== 'fechou' && ` ${formatarMoeda(Math.abs(diferencaFinal))}`}
    </span>
  )
}

/** Trocar para a outra parte (cinza) ou ir conferir e enviar (laranja). */
function Passos({ outra, icone, onOutra, onEnviar }: { outra: string; icone: ReactNode; onOutra: () => void; onEnviar: () => void }) {
  return (
    <div className="flex gap-2">
      <button type="button" onClick={onOutra} className={`botao-secundario ${BOTAO} flex-1`}>
        {icone} {outra}
      </button>
      <button type="button" onClick={onEnviar} className={`botao-primario ${BOTAO} flex-1`}>
        Conferir e enviar <ArrowRight size={17} aria-hidden />
      </button>
    </div>
  )
}

/** Uma linha só para as duas partes: tudo salvo, guardado sozinho ou sem internet. */
function LinhaDaNoite({ f, r, internet, tudoSalvo, ocupado, naoSalvou }: Pick<Props, 'f' | 'r' | 'internet' | 'tudoSalvo' | 'naoSalvou'> & { ocupado: boolean }) {
  const online = internet && f.sinc.estado.online && r.sinc.estado.online
  const chegou = useChegou(f.sinc.estado, r.sinc.estado)
  const classe = 'flex min-h-4 items-center gap-1.5 px-1 text-xs lg:text-[13px]'
  if (ocupado) {
    return (
      <p role="status" className={`${classe} text-gray-700 dark:text-gray-200`}>
        <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-marca-600" aria-hidden /> Salvando...
      </p>
    )
  }
  if (naoSalvou) {
    return (
      <p role="status" className={`${classe} font-semibold text-red-700 dark:text-red-400`}>
        <CircleAlert size={14} className="shrink-0" aria-hidden /> Não terminou de salvar: veja em Enviar
      </p>
    )
  }
  if (!online) {
    return (
      <p role="status" className={`${classe} font-medium text-amber-800 dark:text-amber-300`}>
        <CloudOff size={14} className="shrink-0" aria-hidden /> Sem internet · pode continuar, fica guardado neste aparelho
      </p>
    )
  }
  if (chegou.length > 0) {
    return (
      <div className="px-1">
        <LinhaChegou campos={chegou} />
      </div>
    )
  }
  if (f.pendente || r.pendente) {
    return (
      <p role="status" className={`${classe} text-gray-600 dark:text-gray-300`}>
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden /> Guardado sozinho · falta conferir e enviar
      </p>
    )
  }
  if (!tudoSalvo) return null
  return (
    <p role="status" className={`${classe} text-green-700 dark:text-green-400`}>
      <CheckCircle2 size={14} className="shrink-0" aria-hidden /> Tudo salvo
    </p>
  )
}
