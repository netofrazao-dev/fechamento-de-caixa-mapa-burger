import { useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { CaixaErro } from './Avisos'
import { CampoSenha } from './Entrada'

const MINIMO = 8

/** Força simples da senha, só para orientar (o que se exige é o tamanho mínimo). */
function forca(senha: string): { nivel: 1 | 2 | 3; texto: string; cor: string } {
  if (senha.length < MINIMO) return { nivel: 1, texto: `Curta (mínimo ${MINIMO})`, cor: 'bg-red-600' }
  const pontos = [/[a-z]/.test(senha) && /[A-Z]/.test(senha), /\d/.test(senha), /[^A-Za-z0-9]/.test(senha) || senha.length >= 12].filter(Boolean).length
  if (pontos >= 2) return { nivel: 3, texto: 'Boa', cor: 'bg-green-600' }
  return pontos === 1 ? { nivel: 2, texto: 'Razoável', cor: 'bg-amber-500' } : { nivel: 1, texto: 'Fraca', cor: 'bg-red-600' }
}

/** Escolher a senha nova, digitada duas vezes para não errar. */
export default function SenhaNova({ onPronto, onCancelar }: { onPronto: () => void; onCancelar?: () => void }) {
  const { trocarSenha } = useAuth()
  const [senha, setSenha] = useState('')
  const [repetida, setRepetida] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (salvando) return
    setErro(null)
    if (senha.length < MINIMO) return setErro(`A senha precisa ter pelo menos ${MINIMO} caracteres.`)
    if (senha !== repetida) return setErro('As duas senhas não são iguais.')
    setSalvando(true)
    try {
      await trocarSenha(senha)
      onPronto()
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não consegui salvar a senha.')
      setSalvando(false)
    }
  }

  const f = forca(senha)
  const mudar = (guardar: (v: string) => void) => (valor: string) => {
    guardar(valor)
    setErro(null)
  }
  return (
    <form onSubmit={salvar} className="space-y-4" noValidate>
      <CampoSenha rotulo="Senha nova" autoComplete="new-password" autoFocus value={senha} onChange={mudar(setSenha)}>
        {senha ? (
          <div className="flex items-center gap-2.5" aria-live="polite">
            <span aria-hidden className="grid flex-1 grid-cols-3 gap-1">
              {[1, 2, 3].map((n) => (
                <span key={n} className={`h-1.5 rounded-full ${n <= f.nivel ? f.cor : 'bg-gray-200 dark:bg-gray-800'}`} />
              ))}
            </span>
            <span className="text-xs text-gray-600 dark:text-gray-300">Força: {f.texto}</span>
          </div>
        ) : (
          <p className="text-xs text-gray-600 dark:text-gray-300">Pelo menos {MINIMO} caracteres.</p>
        )}
      </CampoSenha>
      <CampoSenha rotulo="Repita a senha nova" autoComplete="new-password" value={repetida} onChange={mudar(setRepetida)} />
      {erro && <CaixaErro>{erro}</CaixaErro>}
      <div className="flex gap-2">
        {onCancelar && (
          <button type="button" onClick={onCancelar} className="botao-secundario min-h-12 flex-1 text-sm">
            Cancelar
          </button>
        )}
        <button type="submit" disabled={salvando} className="botao-primario min-h-12 flex-1 text-sm">
          {salvando ? 'Salvando...' : 'Salvar senha nova'}
        </button>
      </div>
    </form>
  )
}
