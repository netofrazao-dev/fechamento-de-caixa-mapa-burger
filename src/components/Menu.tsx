import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3,
  Calculator,
  CircleHelp,
  HandCoins,
  History,
  Home,
  LogOut,
  Menu as IconeMenu,
  Moon,
  ScrollText,
  Settings,
  Smartphone,
  Sun,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { formatarDiaMes } from '../lib/datas'
import { useInstalarApp } from '../lib/instalar'
import { lugarNoCelular, NOMES, ROTAS, type Lugar } from '../lib/navegacao'
import { rascunhosSoDesteAparelho } from '../lib/rascunhosAbertos'
import Janela from './Janela'

const ICONES: Record<Lugar, LucideIcon> = {
  inicio: Home,
  fechar: Calculator,
  historico: History,
  relatorios: ScrollText,
  resumos: BarChart3,
  vales: Wallet,
  acerto: HandCoins,
  cadastros: Settings,
  ajuda: CircleHelp,
}

/** Menu de baixo do celular: só o do dia a dia (o resto está em ☰ e dentro das telas). */
const EMBAIXO: Record<'dono' | 'noite', Lugar[]> = {
  dono: ['inicio', 'fechar', 'historico', 'resumos', 'vales'],
  noite: ['inicio', 'fechar', 'historico', 'ajuda'],
}
const NOME_CURTO: Partial<Record<Lugar, string>> = { fechar: 'Fechar' }

/** Menu do computador: tudo, em grupos. */
const DO_LADO: Record<'dono' | 'noite', { titulo?: string; lugares: Lugar[] }[]> = {
  dono: [
    { lugares: ['inicio', 'fechar'] },
    { titulo: 'Consultar', lugares: ['historico', 'relatorios', 'resumos'] },
    { titulo: 'Funcionários', lugares: ['vales', 'acerto'] },
    { titulo: 'Sistema', lugares: ['cadastros', 'ajuda'] },
  ],
  noite: [{ lugares: ['inicio', 'fechar'] }, { titulo: 'Consultar', lugares: ['historico', 'relatorios'] }, { titulo: 'Sistema', lugares: ['ajuda'] }],
}

interface Props {
  lugar: Lugar | null
  noite: boolean
  escuro: boolean
  onTema: () => void
}

/** Sair, perguntando antes se tem algo preenchido que ainda não saiu deste aparelho (sair apaga). */
function useSair(): { sair: () => void; pergunta: ReactNode } {
  const { sair } = useAuth()
  const [presos, setPresos] = useState<string[] | null>(null)
  const dias = presos?.map(formatarDiaMes)
  return {
    sair: () => {
      const lista = [...new Set(rascunhosSoDesteAparelho().map((r) => r.data))].sort()
      if (lista.length > 0) setPresos(lista)
      else void sair()
    },
    pergunta: dias && (
      <Janela titulo="Sair agora perde o que falta enviar" onFechar={() => setPresos(null)}>
        <p className="text-sm text-gray-700 dark:text-gray-200">
          O que foi preenchido em <strong>{dias.join(' e ')}</strong> ainda está só neste aparelho, porque a internet falhou. Se sair
          agora, isso é apagado. Espere a internet voltar e saia depois.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={() => void sair()} className="botao-secundario flex-1 px-3 py-3 text-sm">
            Sair e perder
          </button>
          <button type="button" autoFocus onClick={() => setPresos(null)} className="botao-primario flex-1 px-3 py-3 text-sm">
            Continuar aqui
          </button>
        </div>
      </Janela>
    ),
  }
}

/** Computador: menu sempre à vista, do lado esquerdo. */
export function MenuLateral({ lugar, noite, escuro, onTema }: Props) {
  const { email } = useAuth()
  const instalar = useInstalarApp()
  const { sair, pergunta } = useSair()
  const item = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors'
  const apagado = 'font-semibold text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800'
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-gray-200 bg-white lg:flex dark:border-gray-800 dark:bg-gray-900">
      <Link to={ROTAS.inicio} className="flex items-center gap-3 px-5 pt-5 pb-4">
        <img src="/logo-pequeno.jpg" alt="" className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-marca-500/70" />
        <span className="leading-tight">
          <span className="block font-extrabold tracking-tight text-gray-900 dark:text-gray-100">Mapa Burger</span>
          <span className="block text-xs font-medium text-gray-500 dark:text-gray-400">{noite ? 'Turno da noite' : 'Caixa e relatórios'}</span>
        </span>
      </Link>
      <nav aria-label="Navegação principal" className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        {DO_LADO[noite ? 'noite' : 'dono'].map(({ titulo, lugares }, i) => (
          <div key={titulo ?? i}>
            {titulo && <p className="titulo-bloco px-3 pb-1.5">{titulo}</p>}
            <ul className="space-y-0.5">
              {lugares.map((l) => {
                const Icone = ICONES[l]
                const aqui = l === lugar
                return (
                  <li key={l}>
                    <Link
                      to={ROTAS[l]}
                      aria-current={aqui ? 'page' : undefined}
                      className={`${item} ${aqui ? 'bg-marca-100 font-bold text-marca-900 dark:bg-marca-950/70 dark:text-marca-200' : apagado}`}
                    >
                      <Icone size={18} strokeWidth={aqui ? 2.4 : 2} className="shrink-0" aria-hidden />
                      {NOMES[l]}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="space-y-0.5 border-t border-gray-200 p-3 dark:border-gray-800">
        <button type="button" onClick={onTema} className={`${item} ${apagado}`}>
          {escuro ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />} {escuro ? 'Tema claro' : 'Tema escuro'}
        </button>
        {instalar.podeInstalar && (
          <button type="button" onClick={() => void instalar.instalar()} className={`${item} ${apagado}`}>
            <Smartphone size={18} aria-hidden /> Instalar no computador
          </button>
        )}
        <button type="button" onClick={sair} className={`${item} ${apagado}`}>
          <LogOut size={18} aria-hidden /> Sair
        </button>
        <p className="truncate px-3 pt-1 text-xs text-gray-500 dark:text-gray-400" title={email ?? ''}>
          {email}
        </p>
      </div>
      {pergunta}
    </aside>
  )
}

/** Celular: as telas do dia a dia, ao alcance do dedo. */
export function MenuDeBaixo({ lugar, noite }: Pick<Props, 'lugar' | 'noite'>) {
  const atual = lugarNoCelular(lugar)
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed right-0 bottom-0 left-0 z-20 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden dark:border-gray-800 dark:bg-gray-900/95"
    >
      <div className="mx-auto flex h-14 max-w-2xl px-1">
        {EMBAIXO[noite ? 'noite' : 'dono'].map((l) => {
          const Icone = ICONES[l]
          const aqui = l === atual
          return (
            <Link
              key={l}
              to={ROTAS[l]}
              aria-current={aqui ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[11.5px] ${
                aqui ? 'font-bold text-marca-800 dark:text-marca-300' : 'font-medium text-gray-600 dark:text-gray-300'
              }`}
            >
              <span className={`flex h-7 w-13 items-center justify-center rounded-full transition-colors ${aqui ? 'bg-marca-100 dark:bg-marca-950/70' : ''}`}>
                <Icone size={20} strokeWidth={aqui ? 2.4 : 1.9} aria-hidden />
              </span>
              {NOME_CURTO[l] ?? NOMES[l]}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

/** Celular: ☰ com o que não cabe embaixo (cadastros, ajuda, tema, instalar e sair). */
export function MenuDoTopo({ noite, escuro, onTema }: Omit<Props, 'lugar'>) {
  const { email } = useAuth()
  const instalar = useInstalarApp()
  const { sair, pergunta } = useSair()
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Fecha ao tocar fora ou com Esc
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])

  const item = 'flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-gray-800 hover:bg-gray-100 dark:text-gray-100 dark:hover:bg-gray-800'
  const lugares: Lugar[] = noite ? [] : ['cadastros', 'ajuda']
  const depois = (acao: () => void) => () => {
    setAberto(false)
    acao()
  }
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label="Menu"
        className="-mr-1.5 flex h-11 w-11 items-center justify-center rounded-full text-gray-700 hover:bg-gray-200/60 dark:text-gray-200 dark:hover:bg-gray-800"
      >
        <IconeMenu size={24} />
      </button>
      {aberto && (
        <div
          role="menu"
          className="surgir absolute right-0 z-30 mt-1 w-64 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-black/5 dark:bg-gray-900 dark:ring-white/10"
        >
          {lugares.map((l) => {
            const Icone = ICONES[l]
            return (
              <Link key={l} to={ROTAS[l]} role="menuitem" className={item} onClick={() => setAberto(false)}>
                <Icone size={18} aria-hidden /> {NOMES[l]}
              </Link>
            )
          })}
          <button type="button" role="menuitem" onClick={depois(onTema)} className={item}>
            {escuro ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />} {escuro ? 'Tema claro' : 'Tema escuro'}
          </button>
          {instalar.podeInstalar && (
            <button type="button" role="menuitem" onClick={depois(() => void instalar.instalar())} className={item}>
              <Smartphone size={18} aria-hidden /> Instalar no celular
            </button>
          )}
          <button type="button" role="menuitem" onClick={depois(sair)} className={item}>
            <LogOut size={18} aria-hidden /> Sair
          </button>
          <p className="truncate border-t border-gray-100 px-3 pt-2.5 pb-1.5 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400" title={email ?? ''}>
            {email}
          </p>
        </div>
      )}
      {pergunta}
    </div>
  )
}
