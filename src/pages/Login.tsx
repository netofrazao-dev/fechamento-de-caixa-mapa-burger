import { useState, type FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { CaixaErro } from '../components/Avisos'
import { CampoEmail, CampoSenha, TelaEntrada } from '../components/Entrada'
import { Aviso } from '../components/ui'
import { useAuth } from '../lib/auth'

const BOTAO = 'botao-primario min-h-12 w-full text-base'
const LINK = 'flex min-h-10 w-full items-center justify-center gap-1.5 text-sm font-semibold text-gray-700 underline-offset-2 hover:underline dark:text-gray-200'

export default function Login() {
  const [email, setEmail] = useState('')
  const [esqueceu, setEsqueceu] = useState(false)
  return (
    <TelaEntrada titulo="Mapa Burger" subtitulo="Fechamento de caixa" rodape="Acesso restrito a pessoas autorizadas.">
      {esqueceu ? (
        <PedirLink email={email} onEmail={setEmail} onVoltar={() => setEsqueceu(false)} />
      ) : (
        <Entrar email={email} onEmail={setEmail} onEsqueci={() => setEsqueceu(true)} />
      )}
    </TelaEntrada>
  )
}

interface PropsEmail {
  email: string
  onEmail: (email: string) => void
}

function Entrar({ email, onEmail, onEsqueci }: PropsEmail & { onEsqueci: () => void }) {
  const { entrar } = useAuth()
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [entrando, setEntrando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (entrando) return
    setErro(null)
    if (!email.trim() || !senha) {
      setErro('Preencha o e-mail e a senha.')
      return
    }
    setEntrando(true)
    try {
      await entrar(email, senha)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não consegui entrar.')
      setSenha('')
    } finally {
      setEntrando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <CampoEmail rotulo="E-mail" value={email} onChange={onEmail} />
      <CampoSenha rotulo="Senha" autoComplete="current-password" value={senha} onChange={setSenha} />
      {erro && <CaixaErro>{erro}</CaixaErro>}
      <button type="submit" disabled={entrando} className={BOTAO}>
        {entrando ? 'Entrando...' : 'Entrar'}
      </button>
      <button type="button" onClick={onEsqueci} className={LINK}>
        Esqueci minha senha
      </button>
    </form>
  )
}

/** Manda por e-mail o link para criar uma senha nova. */
function PedirLink({ email, onEmail, onVoltar }: PropsEmail & { onVoltar: () => void }) {
  const { enviarRedefinicao } = useAuth()
  const [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (enviando) return
    setErro(null)
    setEnviando(true)
    try {
      await enviarRedefinicao(email)
      setEnviado(true)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não consegui enviar o e-mail.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <div>
        <h2 className="text-base font-bold text-gray-900 dark:text-gray-100">Esqueci minha senha</h2>
        <p className="mt-0.5 text-sm text-gray-600 dark:text-gray-300">Digite o e-mail do seu login. Vamos mandar um link para você criar uma senha nova.</p>
      </div>
      {enviado ? (
        <Aviso tom="sucesso">
          Pronto! Se esse e-mail estiver cadastrado, o link chega em alguns minutos. Confira também a caixa de spam. O link vale por pouco tempo e só funciona uma
          vez.
        </Aviso>
      ) : (
        <>
          <CampoEmail rotulo="E-mail" value={email} onChange={onEmail} autoFocus />
          {erro && <CaixaErro>{erro}</CaixaErro>}
          <button type="submit" disabled={enviando || !email.trim()} className={BOTAO}>
            {enviando ? 'Enviando...' : 'Enviar link'}
          </button>
        </>
      )}
      <button type="button" onClick={onVoltar} className={LINK}>
        <ArrowLeft size={16} aria-hidden /> Voltar para o login
      </button>
    </form>
  )
}
