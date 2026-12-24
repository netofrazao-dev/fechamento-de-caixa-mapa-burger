import { useEffect, useRef, useState } from 'react'
import { CaixaErro } from '../components/Avisos'
import { TelaEntrada } from '../components/Entrada'
import SenhaNova from '../components/SenhaNova'
import { Aviso } from '../components/ui'
import { lerLinkDeRecuperacao, useAuth } from '../lib/auth'
import { ROTAS } from '../lib/navegacao'

const BOTAO = 'botao-primario flex min-h-12 items-center justify-center text-base'

/**
 * Tela aberta pelo link do e-mail "Esqueci minha senha".
 * Lê o token do endereço, apaga-o da barra (pra não ficar no histórico)
 * e deixa a pessoa escolher a senha nova.
 */
export default function RedefinirSenha() {
  const { sessao, carregando, entrarComLinkDeRecuperacao } = useAuth()
  const [estado, setEstado] = useState<'lendo' | 'pronto' | 'invalido' | 'concluido'>('lendo')
  const [erroLink, setErroLink] = useState<string | null>(null)
  const processado = useRef(false)

  useEffect(() => {
    if (processado.current || carregando) return
    processado.current = true
    const link = lerLinkDeRecuperacao(window.location.hash)
    // Tira o token do endereço na hora.
    if (window.location.hash) window.history.replaceState(null, '', '/redefinir-senha')
    if (link.tipo === 'erro') {
      setErroLink(link.erro ?? 'Link inválido.')
      setEstado('invalido')
      return
    }
    if (link.tipo === 'recuperacao' && link.accessToken && link.refreshToken) {
      entrarComLinkDeRecuperacao(link.accessToken, link.refreshToken)
        .then(() => setEstado('pronto'))
        .catch((e) => {
          setErroLink(e instanceof Error ? e.message : 'Link inválido.')
          setEstado('invalido')
        })
      return
    }
    // Sem token: só dá pra trocar a senha se já estiver logado.
    if (sessao) setEstado('pronto')
    else {
      setErroLink('Abra esta tela pelo link que chegou no seu e-mail.')
      setEstado('invalido')
    }
  }, [carregando, sessao, entrarComLinkDeRecuperacao])

  return (
    <TelaEntrada titulo="Criar senha nova" subtitulo="Mapa Burger · Fechamento de caixa">
      {estado === 'lendo' && <p className="text-sm text-gray-600 dark:text-gray-300">Conferindo o link...</p>}
      {estado === 'invalido' && (
        <>
          <CaixaErro>{erroLink}</CaixaErro>
          <a href="/" className={BOTAO}>
            Ir para o login
          </a>
        </>
      )}
      {estado === 'pronto' && <SenhaNova onPronto={() => setEstado('concluido')} />}
      {estado === 'concluido' && (
        <>
          <Aviso tom="sucesso">Senha alterada! Use a senha nova da próxima vez que entrar.</Aviso>
          <a href={ROTAS.inicio} className={BOTAO}>
            Ir para o sistema
          </a>
        </>
      )}
    </TelaEntrada>
  )
}
