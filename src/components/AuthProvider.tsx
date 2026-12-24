import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { esquecerSessao, sessaoGuardada, supabase } from '../lib/supabase'
import { AuthContext, limparDadosLocais, traduzirErroLogin, type EstadoAuth, type Papel } from '../lib/auth'
import { esquecerTudo } from '../lib/memoria'

const CHAVE_PAPEL = 'mapa-burger-papel'

function papelGuardado(usuarioId: string): Papel | null {
  try {
    const v = localStorage.getItem(`${CHAVE_PAPEL}:${usuarioId}`)
    return v === 'dono' || v === 'noite' ? v : null
  } catch {
    return null
  }
}

function guardarPapel(usuarioId: string, papel: Papel | null) {
  try {
    if (papel) localStorage.setItem(`${CHAVE_PAPEL}:${usuarioId}`, papel)
    else localStorage.removeItem(`${CHAVE_PAPEL}:${usuarioId}`)
  } catch {
    // sem armazenamento: pergunta de novo da próxima vez
  }
}

/**
 * Papel de quem entrou: 'dono' (tudo), 'noite' (só o turno da noite) ou null (fora da lista).
 * Banco sem a migração v14: vale a lista antiga (quem está nela é dono).
 */
async function verificarPapel(usuarioId: string): Promise<Papel | null> {
  const r = await supabase.rpc('papel_usuario')
  if (!r.error) {
    const papel = r.data === 'dono' || r.data === 'noite' ? r.data : null
    guardarPapel(usuarioId, papel)
    return papel
  }
  const funcaoNaoExiste = ['PGRST202', '42883'].includes(r.error.code ?? '') || /papel_usuario/i.test(r.error.message ?? '')
  if (!funcaoNaoExiste) {
    // Sem internet ou erro passageiro: usa o último papel conhecido neste aparelho
    // (o banco continua bloqueando o que não pode).
    return papelGuardado(usuarioId) ?? 'dono'
  }
  const { data, error } = await supabase.rpc('usuario_autorizado')
  // Função ainda não existe (migração v4 não rodou) ou erro de rede: deixa entrar; o banco bloqueia o resto.
  if (error) return 'dono'
  return data === true ? 'dono' : null
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  // Quem já entrou neste aparelho abre direto, mesmo sem internet ou com a sessão vencida
  // (ela é renovada assim que a internet responde; até lá o banco não atende).
  const [sessao, setSessao] = useState<Session | null>(sessaoGuardada)
  const [carregando, setCarregando] = useState(() => !sessaoGuardada())
  // O último papel conhecido vale na hora; a conferência com o banco vem logo depois.
  const [papel, setPapel] = useState<Papel | null | undefined>(() => {
    const id = sessaoGuardada()?.user.id
    return (id && papelGuardado(id)) || undefined
  })

  useEffect(() => {
    let ativo = true
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (ativo) setSessao(data.session ?? sessaoGuardada())
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })

    const { data: inscricao } = supabase.auth.onAuthStateChange((evento, nova) => {
      if (!ativo) return
      const saiu = evento === 'SIGNED_OUT'
      if (saiu) {
        setPapel(undefined)
        esquecerTudo() // quem entrar depois não vê, nem por um instante, as telas de quem saiu
      }
      setSessao(nova ?? (saiu ? null : sessaoGuardada()))
      setCarregando(false)
    })
    return () => {
      ativo = false
      inscricao.subscription.unsubscribe()
    }
  }, [])

  const usuarioId = sessao?.user.id ?? null
  useEffect(() => {
    if (!usuarioId) return
    let ativo = true
    verificarPapel(usuarioId).then((p) => {
      if (ativo) setPapel(p)
    })
    return () => {
      ativo = false
    }
  }, [usuarioId])

  const entrar = useCallback(async (email: string, senha: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha })
    if (error) throw new Error(traduzirErroLogin(error))
  }, [])

  const sair = useCallback(async () => {
    limparDadosLocais()
    setPapel(undefined)
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (!error) return
    // Sem internet para avisar o servidor: sai deste aparelho do mesmo jeito.
    esquecerSessao()
    setSessao(null)
  }, [])

  const trocarSenha = useCallback(async (novaSenha: string) => {
    if (novaSenha.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.')
    const { error } = await supabase.auth.updateUser({ password: novaSenha })
    if (error) throw new Error(traduzirErroLogin(error))
  }, [])

  const enviarRedefinicao = useCallback(async (email: string) => {
    const limpo = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpo)) throw new Error('Digite um e-mail válido.')
    const { error } = await supabase.auth.resetPasswordForEmail(limpo, {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    })
    // Por segurança, a tela não diz se o e-mail existe ou não; só repassa limite/erro de rede.
    if (error && /rate|seconds|security purposes|fetch|network/i.test(error.message)) {
      throw new Error(traduzirErroLogin(error))
    }
  }, [])

  const entrarComLinkDeRecuperacao = useCallback(async (accessToken: string, refreshToken: string) => {
    const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
    if (error) throw new Error(traduzirErroLogin(error))
  }, [])

  const valor = useMemo<EstadoAuth>(
    () => ({
      carregando,
      sessao,
      email: sessao?.user.email ?? null,
      autorizado: sessao && papel !== undefined ? papel !== null : null,
      papel: sessao ? (papel ?? null) : null,
      entrar,
      sair,
      trocarSenha,
      enviarRedefinicao,
      entrarComLinkDeRecuperacao,
    }),
    [carregando, sessao, papel, entrar, sair, trocarSenha, enviarRedefinicao, entrarComLinkDeRecuperacao],
  )

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
