import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, ChevronLeft, CloudOff, Delete, Smartphone } from 'lucide-react'
import { contaDe, mostrarConta, teclar, temOperacao, valorDaConta, type Conta, type TeclaConta } from '../lib/contaEstoque'
import { diaDaSemana, formatarDiaMes } from '../lib/datas'
import { comQuantidade, progressoEstoque, proximoSemContar, type LinhaEstoque } from '../lib/estoque'
import { useTelaAcesa } from '../lib/useTelaAcesa'
import { useToque } from '../lib/useToque'
import type { EstoqueSnapshot } from '../types/fechamento'

interface Props {
  dia: string
  /** Endereço da contagem de hoje, quando a noite aberta já passou. */
  linkDeHoje: string | null
  /** null = ainda buscando a lista de produtos. */
  linhas: LinhaEstoque[] | null
  avisoProdutos: string | null
  onContar: (estoque: EstoqueSnapshot) => void
  online: boolean
  /** Tem número contado que ainda não chegou ao outro aparelho. */
  aEnviar: boolean
  /** O que foi contado aqui e no outro aparelho ao mesmo tempo, com números diferentes. */
  conflitos: string[]
  onFechar: () => void
}

/**
 * Contagem das bebidas em tela cheia, feita para o celular na mão: um produto por vez, com teclado
 * próprio (sem o do aparelho tapando a lista) e contas de fardo. Cada número já fica guardado e vai
 * para o outro aparelho; dá para sair no meio e continuar depois.
 */
export default function ContagemEstoque(p: Props) {
  const { onFechar, linhas } = p
  const janela = useRef<HTMLDialogElement>(null)
  /** O "voltar" do Android avisa duas vezes (cancelar e fechar): só vale a primeira. */
  const fechando = useRef(false)
  function fechar() {
    if (fechando.current) return
    fechando.current = true
    setTimeout(() => (fechando.current = false), 800)
    onFechar()
  }
  useTelaAcesa()

  useEffect(() => {
    const d = janela.current
    if (d && !d.open) {
      if (typeof d.showModal === 'function') d.showModal()
      else d.setAttribute('open', '') // iPhone antigo: abre por cima do mesmo jeito
      focarVisor(d)
    }
    // A página de trás não rola junto.
    const raiz = document.documentElement
    const antes = raiz.style.overflow
    raiz.style.overflow = 'hidden'
    return () => {
      raiz.style.overflow = antes
    }
  }, [])

  return (
    <dialog
      ref={janela}
      aria-label="Contar o estoque"
      onCancel={(e) => {
        e.preventDefault()
        fechar()
      }}
      onClose={fechar}
      className="fixed inset-0 z-50 m-0 h-dvh max-h-none w-full max-w-none touch-manipulation overflow-hidden bg-[#e3e6eb] p-0 text-gray-900 dark:bg-gray-950 dark:text-gray-100"
    >
      {linhas ? (
        <Contagem {...p} linhas={linhas} onFechar={fechar} />
      ) : (
        <div className="mx-auto flex h-full max-w-lg flex-col">
          <Topo onFechar={fechar} subtitulo="Buscando os produtos..." />
        </div>
      )}
    </dialog>
  )
}

/** O foco fica no produto da vez, e não num botão: no teclado do computador, Enter é sempre "próximo". */
const focarVisor = (dentroDe: HTMLElement | null) => dentroDe?.querySelector<HTMLElement>('[data-visor]')?.focus({ preventScroll: true })

function Topo({ onFechar, subtitulo, direita }: { onFechar: () => void; subtitulo: ReactNode; direita?: ReactNode }) {
  return (
    <header className="flex items-center gap-1 px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <button
        type="button"
        onClick={onFechar}
        aria-label="Fechar a contagem"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-700 active:bg-gray-200 dark:text-gray-200 dark:active:bg-gray-800"
      >
        <ChevronLeft size={26} />
      </button>
      <div className="min-w-0 flex-1">
        <h1 className="text-lg font-extrabold leading-tight tracking-tight">Contar o estoque</h1>
        <p className="truncate text-xs text-gray-600 dark:text-gray-300">{subtitulo}</p>
      </div>
      {direita}
    </header>
  )
}

function Contagem({ dia, linkDeHoje, linhas, avisoProdutos, onContar, online, aEnviar, conflitos, onFechar }: Props & { linhas: LinhaEstoque[] }) {
  const toque = useToque()
  const outro = toque ? 'no PC' : 'no celular'
  const progresso = progressoEstoque(linhas)
  const { contados, total } = progresso

  /** undefined = acabou de abrir, sem tocar em nada: acompanha o que ainda chega do outro aparelho. */
  const [escolhido, setEscolhido] = useState<string | null | undefined>(undefined)
  /** Produto que está sendo contado (ao abrir, o primeiro que falta). null = terminou (mostra o resumo). */
  const produto = escolhido === undefined ? proximoSemContar(linhas, null) : escolhido
  /** O que está sendo digitado. null = ainda não mexeu neste produto. */
  const [digitado, setDigitado] = useState<Conta | null>(null)
  // (Um produto pode sair da lista enquanto ela é conferida com o cadastro.)
  const linha = linhas.find((l) => l.produto === produto) ?? null
  const conta = digitado ?? contaDe(linha?.quantidade ?? null)

  const tela = useRef<HTMLDivElement>(null)
  useEffect(() => {
    focarVisor(tela.current)
  }, [])
  function irPara(novo: string | null) {
    setEscolhido(novo)
    setDigitado(null)
    focarVisor(tela.current)
  }

  function digitar(tecla: TeclaConta) {
    if (!linha) return
    const nova = teclar(conta, tecla)
    setEscolhido(linha.produto)
    setDigitado(nova)
    onContar(comQuantidade(linhas, linha.produto, valorDaConta(nova.texto)))
  }
  const avancar = () => linha && irPara(proximoSemContar(linhas, linha.produto))
  function naoTem() {
    if (!linha) return
    onContar(comQuantidade(linhas, linha.produto, 0))
    avancar()
  }

  function aoTeclar(e: KeyboardEvent) {
    if (!linha || e.ctrlKey || e.metaKey || e.altKey) return
    const i = linhas.indexOf(linha)
    if (/^[0-9]$/.test(e.key)) digitar(e.key as TeclaConta)
    else if (e.key === '+') digitar('+')
    else if (e.key === '*' || e.key === 'x' || e.key === 'X') digitar('*')
    else if (e.key === 'Backspace') digitar('apagar')
    else if (e.key === 'ArrowDown' && linhas[i + 1]) irPara(linhas[i + 1].produto)
    else if (e.key === 'ArrowUp' && linhas[i - 1]) irPara(linhas[i - 1].produto)
    else if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button, a')) avancar()
    else return
    e.preventDefault()
  }

  const ultimo = proximoSemContar(linhas, linha?.produto ?? null) === null
  return (
    <div
      ref={tela}
      onKeyDown={aoTeclar}
      className="mx-auto flex h-full max-w-lg flex-col [@media(max-height:480px)_and_(orientation:landscape)]:max-w-none [@media(max-height:480px)_and_(orientation:landscape)]:flex-row"
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <Topo
          onFechar={onFechar}
          subtitulo={`Noite de ${diaDaSemana(dia).replace('-feira', '')}, ${formatarDiaMes(dia)}`}
          direita={
            <p className="shrink-0 pr-2 text-right leading-none" aria-label={`${contados} de ${total} contados`}>
              <span className="text-2xl font-extrabold tabular-nums">{contados}</span>
              <span className="text-sm font-semibold text-gray-600 dark:text-gray-300"> de {total}</span>
            </p>
          }
        />
        <div aria-hidden className="mx-4 h-1.5 shrink-0 overflow-hidden rounded-full bg-gray-300/80 dark:bg-gray-800">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${contados === total ? 'bg-green-600 dark:bg-green-500' : 'bg-marca-600'}`}
            style={{ width: `${total > 0 ? (contados / total) * 100 : 0}%` }}
          />
        </div>
        <Avisos {...{ online, outro, avisoProdutos, conflitos, linkDeHoje, dia }} />
        <Lista linhas={linhas} atual={linha?.produto ?? null} conta={digitado?.texto} onEscolher={irPara} />
      </div>

      <div
        data-visor
        tabIndex={-1}
        className="shrink-0 rounded-t-3xl bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgb(0_0_0/0.12)] outline-none focus-visible:outline-none dark:bg-gray-900 dark:ring-1 dark:ring-white/10 [@media(max-height:480px)_and_(orientation:landscape)]:flex [@media(max-height:480px)_and_(orientation:landscape)]:w-[22rem] [@media(max-height:480px)_and_(orientation:landscape)]:flex-col [@media(max-height:480px)_and_(orientation:landscape)]:justify-center [@media(max-height:480px)_and_(orientation:landscape)]:rounded-none"
      >
        {linha ? (
          <>
            <Visor linha={linha} conta={conta} mexeu={digitado !== null} />
            <Teclado
              onTecla={digitar}
              onNaoTem={naoTem}
              onAvancar={avancar}
              avancar={ultimo ? 'Terminar' : valorDaConta(conta.texto) === null ? 'Pular' : 'Próximo'}
              cheio={valorDaConta(conta.texto) !== null}
            />
          </>
        ) : (
          <Fim
            {...{ progresso, online, aEnviar, outro, onFechar }}
            onContinuar={() => irPara(proximoSemContar(linhas, null))}
          />
        )}
      </div>
    </div>
  )
}

/** Uma linha só, embaixo do progresso: internet, produtos do cadastro e números trocados no outro aparelho. */
function Avisos({ online, outro, avisoProdutos, conflitos, linkDeHoje, dia }: Pick<Props, 'online' | 'avisoProdutos' | 'conflitos' | 'linkDeHoje' | 'dia'> & { outro: string }) {
  const amarelo = 'text-amber-900 dark:text-amber-300'
  return (
    <div role="status" className="space-y-1 px-4 pb-1.5 pt-2 text-xs">
      {linkDeHoje && (
        <p className={`font-semibold ${amarelo}`}>
          Esta é a contagem da noite de {formatarDiaMes(dia)}, não a de hoje.{' '}
          <Link to={linkDeHoje} replace className="underline">
            Ir para a de hoje
          </Link>
        </p>
      )}
      {conflitos.length > 0 && <p className={`font-semibold ${amarelo}`}>Contado também {outro}, com outro número (ficou o daqui): {conflitos.join(', ')}.</p>}
      {avisoProdutos && <p className={amarelo}>{avisoProdutos}</p>}
      {online ? (
        <p className="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
          <Smartphone size={13} className="shrink-0" aria-hidden /> O que você contar aparece {outro} na hora.
        </p>
      ) : (
        <p className={`flex items-center gap-1.5 font-semibold ${amarelo}`}>
          <CloudOff size={13} className="shrink-0" aria-hidden /> Sem internet: pode contar, fica guardado aqui e vai sozinho quando ela voltar.
        </p>
      )}
    </div>
  )
}

/** Todos os produtos, com o que já foi contado. Tocar em qualquer um conta (ou corrige) ele. */
function Lista({ linhas, atual, conta, onEscolher }: { linhas: LinhaEstoque[]; atual: string | null; conta: string | undefined; onEscolher: (produto: string) => void }) {
  const lista = useRef<HTMLUListElement>(null)
  const aberta = useRef(false)
  // O produto da vez fica sempre no meio da lista.
  useEffect(() => {
    const ul = lista.current
    const li = ul?.querySelector<HTMLElement>('[aria-current="true"]')?.parentElement
    if (!ul || !li) return
    const calmo = !aberta.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    aberta.current = true
    ul.scrollTo({ top: li.offsetTop - ul.offsetTop - (ul.clientHeight - li.offsetHeight) / 2, behavior: calmo ? 'instant' : 'smooth' })
  }, [atual])

  return (
    <ul ref={lista} aria-label="Produtos" className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain px-4 pb-4 pt-1">
      {linhas.map((l) => {
        const aqui = l.produto === atual
        const contado = l.quantidade !== null
        return (
          <li key={l.produto}>
            <button
              type="button"
              aria-current={aqui || undefined}
              aria-label={`${l.produto}: ${l.quantidade === null ? 'falta contar' : l.quantidade === 0 ? 'não tem' : l.quantidade}`}
              onClick={() => onEscolher(l.produto)}
              className={`flex min-h-[3.25rem] w-full items-center gap-3 rounded-2xl px-3.5 py-2 text-left ${
                aqui ? 'bg-white shadow-sm ring-2 ring-marca-600 dark:bg-gray-900 dark:ring-marca-500' : 'bg-white/70 active:bg-white dark:bg-gray-900/60 dark:active:bg-gray-900'
              }`}
            >
              <span
                aria-hidden
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                  contado ? 'bg-green-700 text-white dark:bg-green-600' : `border-2 ${aqui ? 'border-marca-600 dark:border-marca-500' : 'border-gray-300 dark:border-gray-600'}`
                }`}
              >
                {contado && <Check size={15} strokeWidth={3} />}
              </span>
              <span className={`min-w-0 flex-1 text-base leading-tight ${aqui ? 'font-bold' : 'font-medium'} ${contado || aqui ? '' : 'text-gray-600 dark:text-gray-300'}`}>
                {l.produto}
                {l.desativado && <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">desativado no cadastro</span>}
              </span>
              <span className="shrink-0 text-right">
                {contado && l.quantidade === 0 && !(aqui && conta) ? (
                  <span className="text-sm font-semibold text-gray-600 dark:text-gray-300">Não tem</span>
                ) : (
                  <span className={`text-xl font-bold tabular-nums ${contado ? '' : 'text-gray-400 dark:text-gray-500'}`}>{l.quantidade ?? '–'}</span>
                )}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** O produto da vez, bem grande, com o número (ou a conta) que está sendo digitado. */
function Visor({ linha, conta, mexeu }: { linha: LinhaEstoque; conta: Conta; mexeu: boolean }) {
  const valor = valorDaConta(conta.texto)
  const comConta = temOperacao(conta.texto)
  return (
    <div role="status" className="flex min-h-[4.75rem] items-center gap-3 px-5 pb-1 pt-3">
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-xl font-extrabold leading-tight tracking-tight">{linha.produto}</p>
        <p className={`mt-0.5 text-sm ${comConta ? 'font-semibold tabular-nums text-marca-800 dark:text-marca-300' : 'text-gray-600 dark:text-gray-300'}`}>
          {comConta ? `${mostrarConta(conta.texto)} =` : valor === null ? 'Quantas tem? Fardos: 3 × 12 + 5' : mexeu ? 'Fardos? Use × e +' : 'Já contado. Digite para trocar.'}
        </p>
      </div>
      <p className={`shrink-0 text-right text-[2.75rem] font-extrabold leading-none tabular-nums tracking-tight ${valor === null ? 'text-gray-300 dark:text-gray-600' : ''}`}>
        {valor ?? '–'}
      </p>
    </div>
  )
}

interface PropsTeclado {
  onTecla: (t: TeclaConta) => void
  onNaoTem: () => void
  onAvancar: () => void
  /** Texto do botão que passa para o próximo. */
  avancar: string
  /** Já tem um número: "Próximo" fica em destaque. */
  cheio: boolean
}

const TECLA =
  'flex h-[3.25rem] select-none items-center justify-center rounded-2xl text-2xl font-bold transition-transform duration-75 active:scale-95 [@media(max-height:620px)]:h-11'
const NUMERO = `${TECLA} bg-gray-100 active:bg-gray-200 dark:bg-gray-800 dark:active:bg-gray-700`
const SINAL = `${TECLA} bg-gray-200/80 text-gray-800 active:bg-gray-300 dark:bg-gray-700/70 dark:text-gray-100 dark:active:bg-gray-600`

function Teclado({ onTecla, onNaoTem, onAvancar, avancar, cheio }: PropsTeclado) {
  const numero = (n: TeclaConta) => (
    <button key={n} type="button" onClick={() => onTecla(n)} className={NUMERO}>
      {n}
    </button>
  )
  return (
    <div role="group" aria-label="Teclado" className="grid grid-cols-4 gap-1.5 px-3 pt-1">
      {(['1', '2', '3'] as const).map(numero)}
      <button type="button" onClick={() => onTecla('apagar')} aria-label="Apagar" className={SINAL}>
        <Delete size={24} aria-hidden />
      </button>
      {(['4', '5', '6'] as const).map(numero)}
      <button type="button" onClick={() => onTecla('*')} aria-label="Vezes" className={SINAL}>
        ×
      </button>
      {(['7', '8', '9'] as const).map(numero)}
      <button type="button" onClick={() => onTecla('+')} aria-label="Mais" className={SINAL}>
        +
      </button>
      <button type="button" onClick={onNaoTem} className={`${SINAL} !text-[15px] leading-tight`}>
        Não tem
      </button>
      {numero('0')}
      <button
        type="button"
        onClick={onAvancar}
        className={`${TECLA} col-span-2 gap-1.5 !text-lg ${
          cheio ? 'bg-marca-700 text-white active:bg-marca-800 dark:active:bg-marca-600' : 'bg-gray-100 text-gray-700 active:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:active:bg-gray-700'
        }`}
      >
        {avancar} {avancar === 'Terminar' ? <Check size={20} aria-hidden /> : <ArrowRight size={20} aria-hidden />}
      </button>
    </div>
  )
}

/** Fim da contagem: quanto deu, o que ficou para trás e se já chegou no outro aparelho. */
function Fim({ progresso, online, aEnviar, outro, onContinuar, onFechar }: {
  progresso: ReturnType<typeof progressoEstoque>
  online: boolean
  aEnviar: boolean
  outro: string
  onContinuar: () => void
  onFechar: () => void
}) {
  const { faltam, contados, unidades } = progresso
  const pronta = faltam.length === 0
  return (
    <div className="space-y-3 px-5 pb-2 pt-5">
      <div className="flex items-start gap-3">
        {pronta && (
          <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-green-700 text-white dark:bg-green-600">
            <Check size={26} strokeWidth={3} />
          </span>
        )}
        <div className="min-w-0" role="status">
          <h2 className="text-xl font-extrabold tracking-tight">
            {pronta ? 'Contagem pronta' : faltam.length === 1 ? 'Falta contar 1' : `Faltam contar ${faltam.length}`}
          </h2>
          <p className="text-sm text-gray-700 dark:text-gray-200">
            {pronta ? `${contados} produto${contados === 1 ? '' : 's'} · ${unidades} unidade${unidades === 1 ? '' : 's'}` : faltam.join(', ')}
          </p>
          {contados > 0 && (
            <p className={`mt-1 text-sm font-semibold ${online ? (aEnviar ? 'text-gray-600 dark:text-gray-300' : 'text-green-700 dark:text-green-400') : 'text-amber-900 dark:text-amber-300'}`}>
              {!online
                ? 'Sem internet: está guardado aqui. Deixe o app aberto que vai sozinho quando ela voltar.'
                : aEnviar
                  ? `Mandando para o outro aparelho...`
                  : `Já está ${outro}: dá para terminar por lá.`}
            </p>
          )}
        </div>
      </div>
      {pronta && <p className="text-xs text-gray-600 dark:text-gray-300">Errou algum número? Toque no produto, na lista.</p>}
      <div className="flex gap-2">
        {!pronta && (
          <button type="button" onClick={onFechar} className="botao-secundario flex-1 py-3.5 text-base">
            Parar aqui
          </button>
        )}
        <button type="button" onClick={pronta ? onFechar : onContinuar} className="botao-primario flex-1 py-3.5 text-base">
          {pronta ? 'Pronto' : 'Contar o que falta'}
        </button>
      </div>
    </div>
  )
}
