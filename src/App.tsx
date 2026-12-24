import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { MapPinOff, WifiOff } from 'lucide-react'
import { lugarAtual, NOMES, ROTAS, TELAS_DA_NOITE } from './lib/navegacao'
import { useRolagemDasTelas } from './lib/rolagem'
import { aplicarTema, lerTemaSalvo } from './lib/theme'
import { turnoDoFormulario } from './lib/turno'
import { useAuth } from './lib/auth'
import { useOnline } from './lib/useOnline'
import { supabaseConfigurado } from './lib/supabase'
import ErrorBoundary from './components/ErrorBoundary'
import { MenuDeBaixo, MenuDoTopo, MenuLateral } from './components/Menu'
import { Carregando, Pagina, Vazio } from './components/ui'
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

/** As abas da noite são uma tela só, que guarda a altura de cada uma. */
const mesmaTela = (de: string, para: string) => TELAS_DA_NOITE.includes(de) && TELAS_DA_NOITE.includes(para)

function Abrindo() {
  return (
    <Pagina>
      <Carregando destaque />
    </Pagina>
  )
}

function NaoEncontrado() {
  return (
    <Pagina>
      <Vazio
        icone={MapPinOff}
        titulo="Página não encontrada"
        acao={
          <Link to={ROTAS.inicio} className="botao-primario inline-block px-5 py-3 text-sm">
            Ir para o início
          </Link>
        }
      >
        O endereço pode estar errado ou o item foi apagado.
      </Vazio>
    </Pagina>
  )
}

function TelaAviso({ titulo, texto, acao }: { titulo: string; texto: string; acao?: React.ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div role="alert" className="cartao w-full max-w-sm p-6 space-y-3 text-center">
        <img src="/logo-pequeno.jpg" alt="" className="w-14 h-14 rounded-full object-cover mx-auto" />
        <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">{titulo}</h1>
        <p className="text-sm text-gray-600 dark:text-gray-300">{texto}</p>
        {acao}
      </div>
    </main>
  )
}

function Sistema() {
  const [escuro, setEscuro] = useState(() => lerTemaSalvo() === 'dark')
  const online = useOnline()
  const { pathname } = useLocation()
  const { papel } = useAuth()
  const noite = papel === 'noite'
  const lugar = lugarAtual(pathname)
  // Na tela da noite, o rodapé já diz que está sem internet (e o que fazer).
  const avisarSemInternet = !online && !TELAS_DA_NOITE.includes(pathname)
  useRolagemDasTelas(mesmaTela)

  useEffect(() => {
    document.title = lugar ? `${NOMES[lugar]} · Mapa Burger` : 'Mapa Burger'
  }, [lugar])

  function alternarTema() {
    const novo = escuro ? 'light' : 'dark'
    aplicarTema(novo)
    setEscuro(novo === 'dark')
  }
  const menu = { lugar, noite, escuro, onTema: alternarTema }

  return (
    <div className="min-h-screen pb-16 lg:pb-0 lg:pl-60">
      <MenuLateral {...menu} />
      <header className="mx-auto flex max-w-2xl items-center gap-2.5 px-4 pt-2.5 pb-0.5 lg:hidden">
        <Link to={ROTAS.inicio} className="flex min-w-0 items-center gap-2.5 rounded-full">
          <img src="/logo-pequeno.jpg" alt="" className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-marca-500/70" />
          <span className="leading-tight">
            <span className="block font-extrabold tracking-tight text-gray-900 dark:text-gray-100">Mapa Burger</span>
            <span className="block text-xs font-medium text-gray-500 dark:text-gray-400">{noite ? 'Turno da noite' : 'Caixa e relatórios'}</span>
          </span>
        </Link>
        <div className="ml-auto">
          <MenuDoTopo {...menu} />
        </div>
      </header>

      {avisarSemInternet && (
        <div role="status" className="mx-auto max-w-2xl px-4 pt-1 lg:max-w-6xl lg:px-8 lg:pt-4">
          <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-100 px-3.5 py-2.5 text-sm font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
            <WifiOff size={16} className="shrink-0" aria-hidden />
            Sem internet. Pode continuar preenchendo: fica guardado neste aparelho. Só dá para salvar e enviar quando a conexão voltar.
          </div>
        </div>
      )}

      <ErrorBoundary>
        <Suspense fallback={<Abrindo />}>
          <Routes>
            <Route path="/" element={<Navigate to={ROTAS.inicio} replace />} />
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
                  <Route key={p} path={p} element={<Navigate to={ROTAS.inicio} replace />} />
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

      <MenuDeBaixo lugar={lugar} noite={noite} />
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
  if (carregando) return <Abrindo />
  if (!sessao) return <Login />
  // Esperando saber o papel (dono ou noite) para mostrar o menu certo.
  if (autorizado === null) return <Abrindo />
  if (autorizado === false) {
    return (
      <TelaAviso
        titulo="Acesso não autorizado"
        texto="Seu login funciona, mas este e-mail não está na lista de pessoas autorizadas a usar o sistema. Peça ao responsável para incluir você."
        acao={
          <button type="button" onClick={sair} className="botao-primario px-6 py-3 text-sm">
            Sair
          </button>
        }
      />
    )
  }
  return <Sistema />
}
