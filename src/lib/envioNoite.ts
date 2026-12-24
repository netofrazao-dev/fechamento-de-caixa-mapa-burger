import type { Vale } from '../types/fechamento'
import { supabase } from './supabase'
import { dataValida } from './vales'

/**
 * Marca de que a noite foi entregue (o PDF saiu). Fica no aparelho e na nuvem, para o outro aparelho
 * e o dono também verem. Guarda as versões que foram enviadas: se o fechamento ou o relatório forem
 * salvos de novo depois, a tela pede para enviar outra vez.
 */
export interface EnvioNoite {
  dia: string
  /** Quando o PDF saiu (ISO). */
  em: string
  /** compartilhado = pela lista de aplicativos do celular; baixado = PDF baixado (computador). */
  como: 'compartilhado' | 'baixado'
  /** Quem estava fechando o caixa. */
  por: string
  /** Versões salvas que foram enviadas (null = a noite foi enviada sem essa parte). */
  fechamento: string | null
  relatorio: string | null
  /** Vales que foram no PDF (são gravados na hora, fora do relatório). */
  vales: string | null
}

/** Para perceber vale lançado ou excluído depois do envio. */
export function assinaturaVales(vales: Pick<Vale, 'id' | 'valor'>[]): string {
  return vales
    .map((v) => `${v.id}:${Math.round(v.valor * 100)}`)
    .sort()
    .join(' ')
}

export type SituacaoEnvio = 'falta' | 'enviado' | 'mudou'

/** Já foi enviado do jeito que está salvo agora? (`vales` null = não dá para comparar) */
export function situacaoDoEnvio(
  envio: EnvioNoite | null,
  agora: { fechamento: string | null; relatorio: string | null; vales: string | null; pendente: boolean },
): SituacaoEnvio {
  if (!envio) return 'falta'
  const igual =
    !agora.pendente &&
    envio.fechamento === agora.fechamento &&
    envio.relatorio === agora.relatorio &&
    (envio.vales === null || agora.vales === null || envio.vales === agora.vales)
  return igual ? 'enviado' : 'mudou'
}

/** Confere o que veio do armazenamento (outra versão do app, dado estragado...). */
export function lerEnvio(x: unknown, dia: string): EnvioNoite | null {
  if (!x || typeof x !== 'object') return null
  const e = x as Partial<EnvioNoite>
  if (e.dia !== dia || typeof e.em !== 'string' || Number.isNaN(Date.parse(e.em))) return null
  return {
    dia,
    em: e.em,
    como: e.como === 'baixado' ? 'baixado' : 'compartilhado',
    por: typeof e.por === 'string' ? e.por : '',
    fechamento: typeof e.fechamento === 'string' ? e.fechamento : null,
    relatorio: typeof e.relatorio === 'string' ? e.relatorio : null,
    vales: typeof e.vales === 'string' ? e.vales : null,
  }
}

/** O envio mais recente entre o deste aparelho e o da nuvem. */
export function maisRecente(a: EnvioNoite | null, b: EnvioNoite | null): EnvioNoite | null {
  if (!a || !b) return a ?? b
  return Date.parse(b.em) > Date.parse(a.em) ? b : a
}

/** No aparelho fica só o último envio. */
const CHAVE_LOCAL = 'mapa-burger-envio'
// Mesmo formato das chaves de rascunho da noite: é o que o banco deixa o login da noite gravar.
const PREFIXO_NUVEM = 'mapa-burger-rascunho-envio-do-dia-'
const chaveNuvem = (dia: string) => `${PREFIXO_NUVEM}${dia}-noite`

export function envioDoAparelho(dia: string): EnvioNoite | null {
  try {
    return lerEnvio(JSON.parse(localStorage.getItem(CHAVE_LOCAL) ?? 'null'), dia)
  } catch {
    return null
  }
}

/** Último envio desta noite (deste aparelho ou de outro). Sem internet: o deste aparelho. */
export async function buscarEnvio(dia: string): Promise<EnvioNoite | null> {
  let nuvem: EnvioNoite | null = null
  try {
    const { data } = await supabase.from('rascunhos').select('dados').eq('chave', chaveNuvem(dia)).maybeSingle()
    nuvem = lerEnvio((data as { dados?: unknown } | null)?.dados, dia)
  } catch {
    // sem internet: vale o deste aparelho
  }
  return maisRecente(envioDoAparelho(dia), nuvem)
}

/** Guarda que a noite foi entregue. Se a nuvem falhar, fica pelo menos neste aparelho. */
export async function registrarEnvio(envio: EnvioNoite): Promise<void> {
  if (!dataValida(envio.dia)) return
  try {
    localStorage.setItem(CHAVE_LOCAL, JSON.stringify(envio))
  } catch {
    // sem acesso ao armazenamento
  }
  const chave = chaveNuvem(envio.dia)
  try {
    const { error } = await supabase.from('rascunhos').upsert({ chave, dados: envio, salvo_em: envio.em })
    // As marcas das noites anteriores não servem para mais nada.
    if (!error) await supabase.from('rascunhos').delete().like('chave', `${PREFIXO_NUVEM}%`).lt('chave', chave)
  } catch {
    // sem internet: fica a deste aparelho
  }
}
