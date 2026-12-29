import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Info, Plus, Sun, TriangleAlert, type LucideIcon } from 'lucide-react'
import { formatarMoeda } from '../lib/calculations'
import { passosAte } from '../lib/rolagem'
import { maiuscula } from '../lib/texto'
import { useLargo } from '../lib/useLargo'
import { somarMeses } from '../lib/vales'
import type { StatusFechamento } from '../types/fechamento'

/**
 * Peças visuais pequenas, repetidas em várias telas
 * (para todas terem o mesmo jeito e ficar fácil de bater o olho).
 */

// ─── A tela ───────────────────────────────────────────────────

/**
 * Moldura de toda tela. `larga` = listas e resumos, que aproveitam a tela do computador; sem isso
 * a tela fica na largura boa de ler e preencher. `rodape` = tem botões presos embaixo ('alto' = em
 * duas linhas no celular).
 */
export function Pagina({ larga, rodape, children }: { larga?: boolean; rodape?: boolean | 'alto'; children: ReactNode }) {
  return (
    <main
      className={`mx-auto max-w-2xl space-y-3 p-4 lg:px-8 lg:pt-7 ${larga ? 'lg:max-w-6xl lg:space-y-4' : 'lg:max-w-3xl'} ${
        rodape === 'alto' ? 'pb-60 md:pb-48 lg:pb-36' : rodape ? 'pb-44 lg:pb-32' : 'pb-24 lg:pb-12'
      }`}
    >
      {children}
    </main>
  )
}

/** Título da tela, com uma linha de explicação, o "voltar" e a ação principal do lado. */
export function CabecalhoPagina({
  titulo,
  subtitulo,
  voltar,
  acao,
}: {
  titulo: ReactNode
  subtitulo?: ReactNode
  /** Tela de onde se chega aqui: "Voltar ao histórico". */
  voltar?: { para: string; texto: string }
  acao?: ReactNode
}) {
  return (
    <header className="space-y-2.5">
      {voltar && <Voltar para={voltar.para}>{voltar.texto}</Voltar>}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-gray-50">{titulo}</h1>
          {subtitulo && <p className="mt-0.5 text-sm text-gray-600 dark:text-gray-300">{subtitulo}</p>}
        </div>
        {acao && <div className="shrink-0">{acao}</div>}
      </div>
    </header>
  )
}

/** Volta para a tela como ela estava (mesmo lugar da lista, mesma busca) se a pessoa veio de lá. */
export function Voltar({ para, children }: { para: string; children: ReactNode }) {
  const navigate = useNavigate()
  return (
    <Link
      to={para}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        const passos = passosAte(para)
        if (passos === null) return
        e.preventDefault()
        navigate(-passos)
      }}
      className="inline-flex items-center gap-1.5 rounded-full bg-white py-1.5 pr-3.5 pl-2.5 text-sm font-semibold text-gray-700 shadow-sm transition-colors hover:bg-gray-50 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
    >
      <ArrowLeft size={16} aria-hidden /> {children}
    </Link>
  )
}

/** Lugar do que está chegando, no formato do que vai aparecer. */
export function Carregando({ linhas = 4, destaque }: { linhas?: number; destaque?: boolean }) {
  return (
    <div role="status" className="surgir-depois space-y-3">
      <span className="sr-only">Carregando...</span>
      {destaque && <div aria-hidden className="esqueleto h-28 !rounded-2xl" />}
      <div aria-hidden className="cartao divide-y divide-gray-100 dark:divide-gray-800">
        {Array.from({ length: linhas }, (_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 p-4">
            <span className="flex-1 space-y-2">
              <span className="esqueleto block h-3.5 w-2/5" />
              <span className="esqueleto block h-3 w-3/5" />
            </span>
            <span className="esqueleto h-5 w-20" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Quando não há nada para mostrar: diz por quê e o que dá para fazer. */
export function Vazio({ icone: Icone, titulo, children, acao }: { icone: LucideIcon; titulo: string; children?: ReactNode; acao?: ReactNode }) {
  return (
    <section className="cartao flex flex-col items-center px-6 py-9 text-center">
      <span aria-hidden className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
        <Icone size={26} />
      </span>
      <p className="font-bold text-gray-900 dark:text-gray-100">{titulo}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-gray-600 dark:text-gray-300">{children}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </section>
  )
}

const TONS = {
  sucesso: [CheckCircle2, 'border-green-200 bg-green-50 text-green-900 dark:border-green-900/70 dark:bg-green-950/40 dark:text-green-200'],
  atencao: [TriangleAlert, 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'],
  info: [Info, 'border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-900/70 dark:bg-sky-950/40 dark:text-sky-200'],
} satisfies Record<string, [LucideIcon, string]>

/** Recado na tela: deu certo, precisa de atenção ou só para saber. (Erro é CaixaErro.) */
export function Aviso({ tom, children, icone }: { tom: keyof typeof TONS; children: ReactNode; icone?: LucideIcon }) {
  const [padrao, cor] = TONS[tom]
  const Icone = icone ?? padrao
  return (
    <div role="status" className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${cor}`}>
      <Icone size={17} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

/**
 * Duas visões da mesma parte do sistema, lado a lado (ex.: Semana e Mês).
 * `soCelular`: no computador as duas já estão no menu lateral.
 */
export function Abas({ rotulo, abas, atual, soCelular }: { rotulo: string; abas: { para: string; texto: string }[]; atual: string; soCelular?: boolean }) {
  return (
    <nav aria-label={rotulo} className={`flex gap-1 rounded-2xl bg-gray-200/80 p-1 dark:bg-gray-900 ${soCelular ? 'lg:hidden' : 'lg:max-w-xs'}`}>
      {abas.map(({ para, texto }) => {
        const aqui = para.split('?')[0] === atual
        return (
          <Link
            key={para}
            to={para}
            aria-current={aqui ? 'page' : undefined}
            className={`flex-1 rounded-xl px-3 py-2 text-center text-sm transition-colors ${
              aqui
                ? 'bg-white font-bold text-gray-900 shadow-sm dark:bg-gray-800 dark:text-gray-50'
                : 'font-semibold text-gray-600 hover:bg-white/50 dark:text-gray-300 dark:hover:bg-gray-800/50'
            }`}
          >
            {texto}
          </Link>
        )
      })}
    </nav>
  )
}

/**
 * Um cartão com título. `recolhe`: no celular vem fechado (um toque abre) e no computador fica aberto;
 * "sempre" vem fechado nos dois (o que quase nunca se olha).
 */
export function Bloco({
  titulo,
  icone: Icone,
  recolhe,
  onAbrir,
  acao,
  children,
}: {
  titulo: string
  icone?: LucideIcon
  recolhe?: boolean | 'sempre'
  /** Chamado ao abrir (para buscar só quando a pessoa quer ver). */
  onAbrir?: () => void
  acao?: ReactNode
  children: ReactNode
}) {
  const largo = useLargo()
  const nome = (
    <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-bold text-gray-900 dark:text-gray-100">
      {Icone && <Icone size={17} className="shrink-0 text-marca-700 dark:text-marca-400" aria-hidden />}
      {titulo}
    </h2>
  )
  if (recolhe === 'sempre' || (recolhe && !largo)) {
    return (
      <details className="cartao group" onToggle={(e) => e.currentTarget.open && onAbrir?.()}>
        <summary className="linha-toque flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl p-4 [&::-webkit-details-marker]:hidden">
          {nome}
          <ChevronDown size={19} className="shrink-0 text-gray-500 transition-transform group-open:rotate-180 dark:text-gray-400" aria-hidden />
        </summary>
        <div className="space-y-4 px-4 pb-4">{children}</div>
      </details>
    )
  }
  return (
    <section aria-label={titulo} className="cartao space-y-4 p-4">
      <div className="flex items-center justify-between gap-3">
        {nome}
        {acao}
      </div>
      {children}
    </section>
  )
}

/** Opções que valem na hora, uma de cada vez (ex.: "Este mês", "Mês passado"). */
export function Opcoes<T extends string>({ rotulo, opcoes, atual, onEscolher }: { rotulo: string; opcoes: [T, string][]; atual: T; onEscolher: (v: T) => void }) {
  return (
    <div role="group" aria-label={rotulo} className="flex flex-wrap gap-1.5">
      {opcoes.map(([valor, texto]) => (
        <button
          key={valor}
          type="button"
          aria-pressed={valor === atual}
          onClick={() => onEscolher(valor)}
          className={`min-h-9 rounded-full px-3 text-[13px] font-semibold transition-colors ${
            valor === atual
              ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700'
          }`}
        >
          {texto}
        </button>
      ))}
    </div>
  )
}

// ─── Dentro da tela ───────────────────────────────────────────

const RESULTADO: Record<StatusFechamento, [texto: string, sinal: string, cor: string]> = {
  fechou: ['Fechou', '✓', 'bg-green-100 text-green-900 dark:bg-green-950/60 dark:text-green-300'],
  sobrou: ['Sobrou', '+', 'bg-blue-100 text-blue-900 dark:bg-blue-950/60 dark:text-blue-300'],
  faltou: ['Faltou', '−', 'bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-300'],
}

/** Como o caixa fechou, curto: "✓ Fechou", "+ Sobrou R$ 5,00", "− Faltou R$ 10,00". */
export function SeloResultado({ status, diferenca }: { status: StatusFechamento; diferenca: number }) {
  const [texto, sinal, cor] = RESULTADO[status]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${cor}`}>
      <span aria-hidden>{sinal}</span>
      {texto}
      {status !== 'fechou' && ` ${formatarMoeda(Math.abs(diferenca))}`}
    </span>
  )
}

/** Um número importante com o nome dele em cima e uma explicação curta embaixo. */
export function Numero({ rotulo, valor, detalhe, cor = '' }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; cor?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{rotulo}</p>
      <p className={`mt-0.5 text-lg leading-tight font-bold tracking-tight ${cor || 'text-gray-900 dark:text-gray-50'}`}>{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{detalhe}</p>}
    </div>
  )
}

/** Número do cartão escuro de destaque. */
export function NumeroDestaque({ rotulo, valor, grande }: { rotulo: string; valor: ReactNode; grande?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-white/75">{rotulo}</p>
      <p className={`font-bold tracking-tight ${grande ? 'text-[26px] leading-tight' : 'mt-0.5 text-lg leading-tight'}`}>{valor}</p>
    </div>
  )
}

/** Ícone num quadradinho colorido (laranja = destaque, cinza = neutro). */
export function IconeBloco({ icone: Icone, tom = 'marca' }: { icone: LucideIcon; tom?: 'marca' | 'neutro' }) {
  return (
    <span
      aria-hidden
      className={`flex items-center justify-center w-9 h-9 shrink-0 rounded-xl ${
        tom === 'marca'
          ? 'bg-marca-100 text-marca-800 dark:bg-marca-950/60 dark:text-marca-300'
          : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
      }`}
    >
      <Icone size={18} />
    </span>
  )
}

/** Título de um cartão: ícone + título + uma linha curta de explicação. */
export function CabecalhoBloco({
  icone,
  titulo,
  subtitulo,
  acao,
}: {
  icone?: LucideIcon
  titulo: ReactNode
  subtitulo?: ReactNode
  acao?: ReactNode
}) {
  return (
    <div className="flex items-center gap-3">
      {icone && <IconeBloco icone={icone} />}
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-bold text-gray-900 dark:text-gray-100">{titulo}</h2>
        {subtitulo && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{subtitulo}</p>}
      </div>
      {acao}
    </div>
  )
}

/**
 * Grupo de campos dentro de uma seção, com um rótulo pequeno em cima.
 * `apagado`: campos que só ficam registrados (não entram em conta) — fundo cinza.
 */
export function Subgrupo({ titulo, apagado, children }: { titulo: string; apagado?: boolean; children: ReactNode }) {
  return (
    <div className={apagado ? 'rounded-xl bg-gray-50 dark:bg-gray-800/50 p-3 space-y-2.5' : 'space-y-2.5'}>
      <p className="titulo-bloco">{titulo}</p>
      {children}
    </div>
  )
}

/** "Adicionar" no fim de uma lista: largo, fácil de acertar com o dedo. */
export function BotaoAdicionar({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-marca-300 dark:border-marca-800 bg-marca-50 dark:bg-marca-950/30 py-2.5 text-sm font-semibold text-marca-800 dark:text-marca-300 hover:bg-marca-100 dark:hover:bg-marca-950/60 disabled:opacity-50"
    >
      <Plus size={16} aria-hidden /> {children}
    </button>
  )
}

/** Faixa com o total de um bloco (bem visível). */
export function LinhaTotal({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="flex justify-between items-center rounded-xl bg-marca-50 dark:bg-marca-950/40 ring-1 ring-marca-200 dark:ring-marca-900 px-3.5 py-2.5">
      <span className="text-sm font-semibold text-marca-900 dark:text-marca-200">{rotulo}</span>
      <span className="text-base font-bold tabular-nums text-gray-900 dark:text-gray-50">{formatarMoeda(valor)}</span>
    </div>
  )
}

/**
 * Escolha do mês: setas para o anterior/próximo e o nome do mês no meio
 * (tocar no nome abre o calendário do aparelho).
 */
export function SeletorMes({
  mes,
  nome,
  onTrocar,
  className = 'cartao',
}: {
  mes: string
  /** Ex.: "dezembro de 2026". */
  nome: string
  onTrocar: (mes: string) => void
  className?: string
}) {
  const mover = (delta: number) => onTrocar(somarMeses(mes, delta))
  const botao = 'p-2.5 rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
  return (
    <section className={`${className} p-2 flex items-center gap-2`}>
      <button type="button" onClick={() => mover(-1)} className={botao} aria-label="Mês anterior">
        <ChevronLeft size={20} />
      </button>
      <label className="relative flex-1 flex items-center justify-center gap-2 rounded-xl py-2 hover:bg-gray-50 dark:hover:bg-gray-800/60 cursor-pointer">
        <CalendarDays size={17} className="text-marca-700 dark:text-marca-400" aria-hidden />
        <span className="text-base font-bold text-gray-900 dark:text-gray-100">{maiuscula(nome)}</span>
        <input
          type="month"
          aria-label="Mês"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          value={mes}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker?.()
            } catch {
              // navegador sem calendário de mês: as setas continuam funcionando
            }
          }}
          onChange={(e) => e.target.value && onTrocar(e.target.value)}
        />
      </label>
      <button type="button" onClick={() => mover(1)} className={botao} aria-label="Próximo mês">
        <ChevronRight size={20} />
      </button>
    </section>
  )
}

/** Selo "Manhã" nos fechamentos e relatórios antigos (a loja hoje só abre à noite, que não precisa de selo). */
export function SeloManha() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-gray-800 px-2 py-0.5 text-xs font-bold text-gray-700 dark:text-gray-200">
      <Sun size={12} aria-hidden /> Manhã
    </span>
  )
}
