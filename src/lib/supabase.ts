import { createClient, type Session } from '@supabase/supabase-js'
import { esquecerTudo, mudaDados } from './memoria'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? ''

/** false quando faltam as variáveis de ambiente (o app mostra uma tela explicando). */
export const supabaseConfigurado = /^https?:\/\//.test(supabaseUrl) && supabaseAnonKey.length > 0

if (!supabaseConfigurado) {
  console.error('Supabase não configurado: defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.')
}

/** Onde a sessão fica guardada neste aparelho. */
const CHAVE_SESSAO = 'mapa-burger-sessao'

/**
 * Pedido ao banco sem ninguém logado. Acontece quando a sessão venceu e não deu para renovar (celular
 * saindo do bolso com o Wi-Fi ruim): o pedido iria com a chave pública, e a resposta "você não vê nada"
 * pareceria "não tem nada salvo". Aqui ele vira falha de internet: a tela fica como está e tenta de novo.
 */
export function semLogin(url: string, autorizacao: string | null, chavePublica: string): boolean {
  return url.includes('/rest/v1/') && (!autorizacao || autorizacao === `Bearer ${chavePublica}`)
}

const buscar: typeof fetch = (entrada, opcoes) => {
  const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
  if (semLogin(url, new Headers(opcoes?.headers).get('Authorization'), supabaseAnonKey)) {
    return Promise.reject(new TypeError('Failed to fetch (sessão ainda não renovada)'))
  }
  if (!mudaDados(url, opcoes?.method)) return fetch(entrada, opcoes)
  // O que as telas guardaram pode ficar velho com esta mudança (antes e depois: outra busca pode estar no meio).
  esquecerTudo()
  return fetch(entrada, opcoes).finally(esquecerTudo)
}

export const supabase = createClient(
  supabaseConfigurado ? supabaseUrl : 'http://supabase-nao-configurado.invalid',
  supabaseConfigurado ? supabaseAnonKey : 'chave-ausente',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Login é só por e-mail e senha; não aceita tokens vindos na URL.
      detectSessionInUrl: false,
      storageKey: CHAVE_SESSAO,
    },
    global: { fetch: buscar },
  },
)

/**
 * Quem está logado neste aparelho, mesmo com a sessão vencida (ela é renovada quando a internet
 * responde). null = ninguém entrou, ou saiu.
 */
export function sessaoGuardada(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE_SESSAO) ?? 'null') as Session | null
    return s?.user?.id && s.refresh_token ? s : null
  } catch {
    return null
  }
}

/** Tira a sessão deste aparelho sem depender da internet. */
export function esquecerSessao(): void {
  try {
    localStorage.removeItem(CHAVE_SESSAO)
  } catch {
    // sem acesso ao armazenamento
  }
}
