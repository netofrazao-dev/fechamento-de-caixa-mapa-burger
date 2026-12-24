import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom'
import {
  BarChart3,
  CircleHelp,
  History,
  Home,
  LogOut,
  Moon,
  PlusSquare,
  ScrollText,
  Settings,
  Smartphone,
  Sun,
  UserCircle2,
  Wallet,
  WifiOff,
} from 'lucide-react'
import { ROTA_ESTOQUE, ROTAS_NOITE } from './lib/noite'
import { aplicarTema, lerTemaSalvo } from './lib/theme'
import { turnoDoFormulario } from './lib/turno'
import { useAuth } from './lib/auth'
import { useOnline } from './lib/useOnline'
import { useInstalarApp } from './lib/instalar'
import { supabaseConfigurado } from './lib/supabase'
import ErrorBoundary from './components/ErrorBoundary'
import Login from './pages/Login'
import RedefinirSenha from './pages/RedefinirSenha'

// Cada tela é baixada só quando é aberta (app abre mais rápido no celular).
const Hoje = lazy(() => import('./pages/Hoje'))
const HojeNoite = lazy(() => import('./pages/HojeNoite'))
const Noite = lazy(() => import('./pages/Noite'))
const NovoFechamento = lazy(() => import('./pages/NovoFechamento'))
const Historico = lazy(() => import('./pages/Historico'))
const FechamentoDetalhe = lazy(() => import('./pages/FechamentoDetalhe'))
const RelatorioMensal = lazy(() => import('./pages/RelatorioMensal'))
const RelatorioSemanal = lazy(() => import('./pages/RelatorioSemanal'))
const Relatorios = lazy(() => import('./pages/Relatorios'))
const RelatorioForm = lazy(() => import('./pages/RelatorioForm'))
const Vales = lazy(() => import('./pages/Vales'))
const NovoVale = lazy(() => import('./pages/NovoVale'))
const Cadastros = lazy(() => import('./pages/Cadastros'))
const Acerto = lazy(() => import('./pages/Acerto'))
const Ajuda = lazy(() => import('./pages/Ajuda'))

/**
 * /novo, /relatorios/novo e /enviar são as três abas da mesma tela (a noite), que continua montada
 * ao trocar de uma para outra: nada do que foi preenchido some. /estoque é a contagem das bebidas,
 * que abre por cima dela.
 * O dono ainda abre dias antigos da manhã (?turno=manha), nas telas separadas: cada dia é uma tela
 * nova, sem levar valores nem rascunho de um dia para o outro.
 */
function FormularioDoDia() {
  const [sp] = useSearchParams()
  const { pathname } = useLocation()
  const { papel } = useAuth()
  if (turnoDoFormulario(papel, sp.get('turno')) === 'noite') return <Noite />
  const chave = `novo-${sp.get('data') ?? ''}-manha`
  return pathname === '/novo' ? <NovoFechamento key={chave} /> : <RelatorioForm key={chave} />
}
// Edição: cada registro é uma tela nova (não sobra nada do anterior ao trocar de um para outro).
function RelatorioDoRegistro() {
  const { id } = useParams<{ id: string }>()
  return <RelatorioForm key={`editar-${id}`} />
}
function EditarFechamentoDoRegistro() {
  const { id } = useParams<{ id: string }>()
  return <NovoFechamento key={`editar-${id}`} />
}

/** As três abas e a contagem do estoque, que abre por cima delas. */
const TELAS_DA_NOITE = [...Object.values(ROTAS_NOITE), ROTA_ESTOQUE]

const abasDono = [
  { to: '/hoje', label: 'Hoje', icon: Home },
  { to: '/novo', label: 'Fechar', icon: PlusSquare },
  { to: '/historico', label: 'Histórico', icon: History },
  { to: '/mensal', label: 'Resumos', icon: BarChart3 },
  { to: '/relatorios', label: 'Relatórios', icon: ScrollText },
  { to: '/vales', label: 'Vales', icon: Wallet },
]

// Login da noite: só o que é do turno da noite (o banco também bloqueia o resto).
const abasNoite = [
  { to: '/hoje', label: 'Início', icon: Home },
  { to: '/novo', label: 'Fechar', icon: PlusSquare },
  { to: '/relatorios', label: 'Relatórios', icon: ScrollText },
  { to: '/historico', label: 'Histórico', icon: History },
  { to: '/ajuda', label: 'Ajuda', icon: CircleHelp },
]

function Carregando() {
  return (
    <div className="max-w-2xl mx-auto p-4 text-sm text-gray-400 dark:text-gray-500" role="status">
      Carregando...
    </div>
  )
}

function NaoEncontrado() {
  return (
    <div className="max-w-2xl mx-auto p-4">
      <div className="rounded-2xl bg-white dark:bg-gray-900 shadow-sm p-6 text-center space-y-3">
        <p className="text-lg font-bold text-gray-900 dark:text-gray-100">Página não encontrada</p>
        <p className="text-sm text-gray-500 dark:text-gray-400">O endereço pode estar errado ou o item foi removido.</p>
        <Link to="/hoje" className="inline-block rounded-xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 px-4 py-2.5 text-sm font-semibold text-white">
          Ir para o início
        </Link>
      </div>
    </div>
  )
}

function TelaAviso({ titulo, texto, acao }: { titulo: string; texto: string; acao?: React.ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div role="alert" className="w-full max-w-sm rounded-2xl bg-white dark:bg-gray-900 shadow-sm p-6 space-y-3 text-center">
        <img src="/logo-pequeno.jpg" alt="" className="w-14 h-14 rounded-full object-cover mx-auto" />
        <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">{titulo}</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">{texto}</p>
        {acao}
      </div>
    </main>
  )
}

function MenuConta({ escuro, alternarTema }: { escuro: boolean; alternarTema: () => void }) {
  const { email, sair, papel } = useAuth()
  const instalar = useInstalarApp()
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Fecha ao tocar fora ou com Esc
  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])

  const item = 'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label="Menu da conta"
        className="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-200/60 dark:hover:bg-gray-800"
      >
        <UserCircle2 size={24} />
      </button>
      {aberto && (
        <div role="menu" className="absolute right-0 mt-1 w-64 rounded-xl bg-white dark:bg-gray-900 shadow-lg ring-1 ring-black/5 dark:ring-white/10 p-1.5 z-30">
          <p className="px-3 py-2 text-xs text-gray-400 dark:text-gray-500 truncate" title={email ?? ''}>
            {email}
          </p>
          {papel !== 'noite' && (
            <Link to="/cadastros" role="menuitem" className={item} onClick={() => setAberto(false)}>
              <Settings size={16} /> Cadastros, cópias e conta
            </Link>
          )}
          <Link to="/ajuda" role="menuitem" className={item} onClick={() => setAberto(false)}>
            <CircleHelp size={16} /> Como usar (ajuda)
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              alternarTema()
              setAberto(false)
            }}
            className={item}
          >
            {escuro ? <Sun size={16} /> : <Moon size={16} />} {escuro ? 'Tema claro' : 'Tema escuro'}
          </button>
          {instalar.podeInstalar && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setAberto(false)
                instalar.instalar()
              }}
              className={item}
            >
              <Smartphone size={16} /> Instalar app no celular
            </button>
          )}
          <button type="button" role="menuitem" onClick={sair} className={`${item} text-red-600 dark:text-red-400`}>
            <LogOut size={16} /> Sair
          </button>
        </div>
      )}
    </div>
  )
}

function Sistema() {
  const [escuro, setEscuro] = useState(() => lerTemaSalvo() === 'dark')
  const online = useOnline()
  const { pathname } = useLocation()
  const { papel } = useAuth()
  const noite = papel === 'noite'
  const abas = noite ? abasNoite : abasDono

  function alternarTema() {
    const novo = escuro ? 'light' : 'dark'
    aplicarTema(novo)
    setEscuro(novo === 'dark')
  }

  return (
    <div className="min-h-screen pb-16">
      <header className="flex items-center gap-2.5 px-4 pt-3 pb-1 max-w-2xl mx-auto">
        <Link to="/hoje" className="flex items-center gap-2.5 min-w-0 rounded-full">
          <img src="/logo-pequeno.jpg" alt="" className="w-9 h-9 rounded-full object-cover shrink-0 ring-2 ring-marca-500/70" />
          <span className="leading-tight">
            <span className="block font-extrabold text-gray-900 dark:text-gray-100 tracking-tight">Mapa Burger</span>
            <span className="block text-[11px] font-medium text-gray-500 dark:text-gray-400">
              {noite ? 'Turno da noite' : 'Caixa e relatórios'}
            </span>
          </span>
        </Link>
        <div className="ml-auto">
          <MenuConta escuro={escuro} alternarTema={alternarTema} />
        </div>
      </header>

      {!online && (
        <div role="status" className="max-w-2xl mx-auto px-4">
          <div className="flex items-center gap-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-100 dark:bg-amber-950/60 px-3.5 py-2.5 text-sm font-medium text-amber-950 dark:text-amber-200">
            <WifiOff size={16} className="shrink-0" />
            Sem internet. Pode continuar preenchendo: fica guardado neste aparelho. Só dá para salvar e enviar quando a conexão voltar.
          </div>
        </div>
      )}

      <ErrorBoundary>
        <Suspense fallback={<Carregando />}>
          <Routes>
            <Route path="/" element={<Navigate to="/hoje" replace />} />
            <Route path="/hoje" element={noite ? <HojeNoite /> : <Hoje />} />
            <Route element={<FormularioDoDia />}>
              {TELAS_DA_NOITE.map((p) => (
                <Route key={p} path={p} element={null} />
              ))}
            </Route>
            <Route path="/historico" element={<Historico />} />
            {!noite && <Route path="/mensal" element={<RelatorioMensal />} />}
            {!noite && <Route path="/semanal" element={<RelatorioSemanal />} />}
            <Route path="/relatorios" element={<Relatorios />} />
            <Route path="/relatorios/:id" element={<RelatorioDoRegistro />} />
            <Route path="/fechamento/:id" element={<FechamentoDetalhe />} />
            <Route path="/fechamento/:id/editar" element={<EditarFechamentoDoRegistro />} />
            <Route path="/ajuda" element={<Ajuda />} />
            {noite ? (
              // Telas do dono: o login da noite volta para o início.
              <>
                {['/mensal', '/semanal', '/vales', '/vales/*', '/cadastros', '/acerto'].map((p) => (
                  <Route key={p} path={p} element={<Navigate to="/hoje" replace />} />
                ))}
              </>
            ) : (
              <>
                <Route path="/vales" element={<Vales />} />
                <Route path="/vales/novo" element={<NovoVale key="novo" />} />
                <Route path="/vales/:id/editar" element={<NovoVale key="editar" />} />
                <Route path="/cadastros" element={<Cadastros />} />
                <Route path="/acerto" element={<Acerto />} />
              </>
            )}
            <Route path="*" element={<NaoEncontrado />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>

      <nav
        aria-label="Navegação principal"
        className="fixed bottom-0 left-0 right-0 z-20 bg-white/95 dark:bg-gray-900/95 backdrop-blur border-t border-gray-200 dark:border-gray-800 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex max-w-2xl mx-auto px-1">
          {abas.map(({ to, label, icon: Icon }) => {
            // As três abas da noite são o "Fechar" (mesmo a do relatório).
            const ativa = TELAS_DA_NOITE.includes(pathname)
              ? to === '/novo'
              : pathname === to ||
                pathname.startsWith(`${to}/`) ||
                (to === '/novo' && pathname.startsWith('/fechamento/')) ||
                (to === '/vales' && pathname.startsWith('/acerto')) ||
                (to === '/mensal' && pathname.startsWith('/semanal'))
            return (
              <Link
                key={to}
                to={to}
                aria-current={ativa ? 'page' : undefined}
                className={`flex-1 flex flex-col items-center gap-0.5 pt-1.5 pb-2 text-[10.5px] ${
                  ativa ? 'font-bold text-marca-800 dark:text-marca-300' : 'font-medium text-gray-500 dark:text-gray-400'
                }`}
              >
                <span
                  className={`flex items-center justify-center w-12 h-7 rounded-full transition-colors ${
                    ativa ? 'bg-marca-100 dark:bg-marca-950/70' : ''
                  }`}
                >
                  <Icon size={20} strokeWidth={ativa ? 2.4 : 1.8} />
                </span>
                {label}
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

export default function App() {
  const { carregando, sessao, autorizado, sair } = useAuth()
  const { pathname, hash } = useLocation()

  if (!supabaseConfigurado) {
    return (
      <TelaAviso
        titulo="Sistema não configurado"
        texto="Faltam as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (no arquivo .env ou nas configurações da Vercel)."
      />
    )
  }
  // Link do e-mail "Esqueci minha senha" (também se o Supabase mandar para a raiz do site).
  if (pathname === '/redefinir-senha' || /type=recovery|error_code=/.test(hash)) return <RedefinirSenha />
  if (carregando) return <Carregando />
  if (!sessao) return <Login />
  // Esperando saber o papel (dono ou noite) para mostrar o menu certo.
  if (autorizado === null) return <Carregando />
  if (autorizado === false) {
    return (
      <TelaAviso
        titulo="Acesso não autorizado"
        texto="Seu login funciona, mas este e-mail não está na lista de pessoas autorizadas a usar o sistema. Peça ao responsável para incluir você."
        acao={
          <button type="button" onClick={sair} className="rounded-xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 px-4 py-2.5 text-sm font-semibold text-white">
            Sair
          </button>
        }
      />
    )
  }
  return <Sistema />
}
