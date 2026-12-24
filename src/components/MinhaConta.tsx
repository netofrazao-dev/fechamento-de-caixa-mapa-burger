import { useState } from 'react'
import { CircleUserRound } from 'lucide-react'
import { useAuth } from '../lib/auth'
import SenhaNova from './SenhaNova'
import { Aviso, Bloco } from './ui'

/** Com que e-mail entrou, e trocar a senha. (Sair fica no menu.) */
export default function MinhaConta() {
  const { email } = useAuth()
  const [senha, setSenha] = useState<'parada' | 'trocando' | 'pronta'>('parada')
  return (
    <Bloco icone={CircleUserRound} titulo="Minha conta">
      <p className="-mt-2 truncate text-sm text-gray-600 dark:text-gray-300">{email}</p>
      {senha === 'pronta' && <Aviso tom="sucesso">Senha alterada. Use a nova da próxima vez que entrar.</Aviso>}
      {senha === 'trocando' ? (
        <div className="surgir">
          <SenhaNova onPronto={() => setSenha('pronta')} onCancelar={() => setSenha('parada')} />
        </div>
      ) : (
        <button type="button" onClick={() => setSenha('trocando')} className="botao-secundario min-h-10 px-4 text-sm">
          Trocar a senha
        </button>
      )}
    </Bloco>
  )
}
