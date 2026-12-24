import { supabase } from './supabase'
import { PREFIXO_FOTO } from './mesclagem'
import type { ArmazemLocal, ArmazemRemoto, EnvelopeRascunho } from './sincronia'

/**
 * Onde a sincronia guarda as coisas de verdade: a tabela `rascunhos` do
 * Supabase (rascunho compartilhado do dia + fotos à parte) e o localStorage
 * do aparelho.
 */

/** Fotos ficam em linhas próprias (fora do padrão "mapa-burger-rascunho-%" das listas). */
const PREFIXO_LINHA_FOTO = 'mapa-burger-foto-'
const TEMPO_LIMITE_MS = 15_000

interface RespostaSupabase {
  error: { code?: string; message?: string } | null
  status?: number
}

/** Sinal que cancela a requisição se a internet travar (para não prender o salvar). */
export function tempoLimite(ms = TEMPO_LIMITE_MS): AbortSignal | undefined {
  return typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(ms) : undefined
}

/** Não passa sozinho: banco sem a tabela de rascunhos, ou login sem permissão nela. */
const SEM_RASCUNHOS = ['42P01', 'PGRST205', '42501']

/**
 * 'sem-rascunhos' = segue sem o rascunho compartilhado. Qualquer outro erro (internet, servidor
 * ocupado, sessão vencida) é 'agora-nao': nunca vira "não tem nada na nuvem", senão o que veio do
 * outro aparelho sumiria da tela até a próxima conferência.
 */
export function motivoDaFalha(r: RespostaSupabase): 'agora-nao' | 'sem-rascunhos' | null {
  if (!r.error) return null
  return SEM_RASCUNHOS.includes(r.error.code ?? '') ? 'sem-rascunhos' : 'agora-nao'
}

/**
 * Por que o rascunho não foi gravado: undefined = não deu agora (tenta de novo); 'indisponivel' = a nuvem não aceita
 * (sem a tabela, ou recusou este conteúdo e recusaria de novo): segue só com o registro salvo, sem impedir de salvar.
 */
export function naoGravou(r: RespostaSupabase): 'indisponivel' | undefined {
  return motivoDaFalha(r) === 'sem-rascunhos' || [400, 413, 422].includes(r.status ?? 0) ? 'indisponivel' : undefined
}

/** O aparelho sabe que está sem internet: nem tenta (a renovação do login ficaria insistindo por muitos segundos). */
const semRede = () => typeof navigator !== 'undefined' && navigator.onLine === false

function linhaFoto(assinatura: string): string {
  return PREFIXO_LINHA_FOTO + assinatura.slice(PREFIXO_FOTO.length)
}

function comSinal<T extends { abortSignal: (s: AbortSignal) => T }>(q: T): T {
  const s = tempoLimite()
  return s ? q.abortSignal(s) : q
}

export const remotoSupabase: ArmazemRemoto = {
  async ler(chave) {
    if (semRede()) return undefined
    try {
      const r = await comSinal(supabase.from('rascunhos').select('dados').eq('chave', chave)).maybeSingle()
      const f = motivoDaFalha(r)
      if (f) return f === 'agora-nao' ? undefined : null
      const dados = (r.data as { dados: EnvelopeRascunho } | null)?.dados
      return dados && dados.v === 2 ? dados : null
    } catch {
      return undefined
    }
  },

  async versao(chave) {
    if (semRede()) return undefined
    try {
      const r = await comSinal(supabase.from('rascunhos').select('versao:dados->>versao').eq('chave', chave))
        .retry(false)
        .maybeSingle()
      const f = motivoDaFalha(r)
      if (f) return f === 'agora-nao' ? undefined : null
      return (r.data as { versao: string | null } | null)?.versao ?? null
    } catch {
      return undefined
    }
  },

  async gravar(chave, env, esperado) {
    if (semRede()) return undefined
    try {
      if (esperado === null) {
        const r = await comSinal(supabase.from('rascunhos').insert({ chave, dados: env, salvo_em: env.salvoEm }))
        if (!r.error) return true
        return r.error.code === '23505' ? false : naoGravou(r) // (repetido: alguém criou antes)
      }
      const r = await comSinal(
        supabase
          .from('rascunhos')
          .update({ dados: env, salvo_em: env.salvoEm })
          .eq('chave', chave)
          .eq('dados->>versao', esperado)
          .select('chave'),
      )
      return r.error ? naoGravou(r) : (r.data?.length ?? 0) > 0
    } catch {
      return undefined
    }
  },

  async apagar(chave, esperado) {
    try {
      let q = supabase.from('rascunhos').delete().eq('chave', chave)
      if (esperado !== null) q = q.eq('dados->>versao', esperado)
      const r = await comSinal(q.select('chave'))
      const f = motivoDaFalha(r)
      if (f) return f === 'agora-nao' ? undefined : true
      return esperado === null || ((r.data as unknown[] | null)?.length ?? 0) > 0
    } catch {
      return undefined
    }
  },

  async lerFoto(assinatura) {
    try {
      const r = await comSinal(supabase.from('rascunhos').select('dados').eq('chave', linhaFoto(assinatura))).maybeSingle()
      const f = motivoDaFalha(r)
      if (f) return f === 'agora-nao' ? undefined : null
      const imagem = (r.data as { dados: { imagem?: string } } | null)?.dados?.imagem
      return typeof imagem === 'string' && imagem.startsWith('data:image/') ? imagem : null
    } catch {
      return undefined
    }
  },

  async gravarFoto(assinatura, dataUrl) {
    try {
      const r = await supabase
        .from('rascunhos')
        .upsert({ chave: linhaFoto(assinatura), dados: { imagem: dataUrl }, salvo_em: new Date().toISOString() })
        .abortSignal(tempoLimite(60_000) ?? new AbortController().signal)
      return !r.error
    } catch {
      return false
    }
  },

  async apagarFoto(assinatura) {
    try {
      await supabase.from('rascunhos').delete().eq('chave', linhaFoto(assinatura))
    } catch {
      // fica para depois; não atrapalha nada
    }
  },
}

export const localNavegador: ArmazemLocal = {
  ler(chave) {
    try {
      const bruto = localStorage.getItem(chave)
      return bruto ? JSON.parse(bruto) : null
    } catch {
      return null
    }
  },
  gravar(chave, valor) {
    try {
      localStorage.setItem(chave, JSON.stringify(valor))
      return true
    } catch {
      return false
    }
  },
  apagar(chave) {
    try {
      localStorage.removeItem(chave)
    } catch {
      // sem acesso ao armazenamento
    }
  },
}

/** Por quanto tempo fica no aparelho a cópia de um dia já salvo (serve para abrir sem internet). */
const GUARDAR_COPIA_MS = 3 * 24 * 3600_000

/** Apaga as cópias antigas de dias já salvos. O que ainda não foi salvo nunca é apagado. */
export function limparCopiasAntigas(agora = Date.now()): void {
  try {
    for (const chave of Object.keys(localStorage)) {
      if (!chave.startsWith('mapa-burger-rascunho-')) continue
      const r = localNavegador.ler(chave) as { v?: number; pendente?: boolean; salvoEm?: string } | null
      if (r?.v === 2 && r.pendente === false && agora - Date.parse(r.salvoEm ?? '') > GUARDAR_COPIA_MS) localStorage.removeItem(chave)
    }
  } catch {
    // sem acesso ao armazenamento
  }
}

/** Identificação deste aparelho/navegador (só para saber o que veio "do outro aparelho"). */
export function idDoAparelho(): string {
  const CHAVE = 'mapa-burger-aparelho'
  try {
    const atual = localStorage.getItem(CHAVE)
    if (atual) return atual
    const novo = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
    localStorage.setItem(CHAVE, novo)
    return novo
  } catch {
    return 'aparelho'
  }
}
