import { supabase } from './supabase'
import { lerRascunho, limparRascunho } from './draft'
import { assinaturaFoto, mesmoConteudo } from './mesclagem'
import { dataValida } from './vales'
import { calcularResultado } from './calculations'
import { parametroTurno } from './turno'
import type { Ajuste, DadosBrendi, DadosLC, EstoqueItem } from '../types/fechamento'

/**
 * Rascunhos de fechamento e relatório que ainda não foram salvos — deste
 * aparelho (localStorage) e da nuvem (começados em outro aparelho). Servem
 * para mostrar "em andamento" e o botão "continuar".
 */

export type TipoRascunhoAberto = 'fechamento' | 'relatorio'

export interface DestinoRascunho {
  tipo: TipoRascunhoAberto
  chave: string
  /** Onde continuar (abre o formulário que restaura este rascunho). */
  link: string
  /** true = alterações não salvas de um fechamento/relatório que já existe. */
  edicao: boolean
  registroId?: string
  /** Dia do rascunho compartilhado (vem na própria chave). */
  dia?: string
  /** Turno (na chave: "-noite" no fim). Sem turno = manhã. */
  turno?: 'manha' | 'noite'
}

export interface RascunhoAberto extends DestinoRascunho {
  /** Dia do formulário (campo "data" do rascunho). */
  data: string
  salvoEm: string
  dados: Record<string, unknown>
}

const FECH = 'mapa-burger-rascunho-fechamento'
const REL = 'mapa-burger-rascunho-relatorio'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Rascunho compartilhado do dia e turno (o mesmo no PC e no celular). */
function doDia(chave: string, prefixo: string): { dia: string; turno: 'manha' | 'noite' } | null {
  if (!chave.startsWith(prefixo)) return null
  let resto = chave.slice(prefixo.length)
  let turno: 'manha' | 'noite' = 'manha'
  if (resto.endsWith('-noite')) {
    turno = 'noite'
    resto = resto.slice(0, -'-noite'.length)
  }
  return dataValida(resto) ? { dia: resto, turno } : null
}

/** Entende a chave do rascunho (mesmas chaves usadas pelos formulários). */
export function interpretarChave(chave: string): DestinoRascunho | null {
  const rel = doDia(chave, `${REL}-do-dia-`)
  if (rel) {
    const link = `/relatorios/novo?data=${rel.dia}${parametroTurno(rel.turno)}`
    return { tipo: 'relatorio', chave, link, edicao: false, dia: rel.dia, turno: rel.turno }
  }
  const fech = doDia(chave, `${FECH}-do-dia-`)
  if (fech) {
    const link = `/novo?data=${fech.dia}${parametroTurno(fech.turno)}`
    return { tipo: 'fechamento', chave, link, edicao: false, dia: fech.dia, turno: fech.turno }
  }
  if (chave.startsWith(`${REL}-do-dia-`) || chave.startsWith(`${FECH}-do-dia-`)) return null
  // Daqui para baixo: rascunhos do formato antigo, que só existia no turno da manhã.
  if (chave === FECH) return { tipo: 'fechamento', chave, link: `/novo${parametroTurno('manha', '?')}`, edicao: false }
  if (chave.startsWith(`${FECH}-dia-`)) {
    const dia = chave.slice(`${FECH}-dia-`.length)
    return dataValida(dia) ? { tipo: 'fechamento', chave, link: `/novo?data=${dia}${parametroTurno('manha')}`, edicao: false } : null
  }
  if (chave.startsWith(`${FECH}-`)) {
    const id = chave.slice(`${FECH}-`.length)
    return UUID.test(id) ? { tipo: 'fechamento', chave, link: `/fechamento/${id}/editar`, edicao: true, registroId: id } : null
  }
  if (chave === `${REL}-novo`) return { tipo: 'relatorio', chave, link: `/relatorios/novo${parametroTurno('manha', '?')}`, edicao: false }
  if (chave.startsWith(`${REL}-novo-`)) {
    const dia = chave.slice(`${REL}-novo-`.length)
    return dataValida(dia) ? { tipo: 'relatorio', chave, link: `/relatorios/novo?data=${dia}${parametroTurno('manha')}`, edicao: false } : null
  }
  if (chave.startsWith(`${REL}-`)) {
    const id = chave.slice(`${REL}-`.length)
    return UUID.test(id) ? { tipo: 'relatorio', chave, link: `/relatorios/${id}`, edicao: true, registroId: id } : null
  }
  return null
}

/** Campos que são só rótulos (não algo que a pessoa preencheu). */
const SO_ROTULO = new Set(['data', 'turno', 'tipo', 'produto', 'responsavel'])

/** true se o rascunho tem algo preenchido além da data (número > 0, texto, lista, foto...). */
export function temConteudo(valor: unknown, chave?: string): boolean {
  if (chave && SO_ROTULO.has(chave)) return false
  if (valor === null || valor === undefined || valor === false) return false
  if (typeof valor === 'number') return valor !== 0 && Number.isFinite(valor)
  if (typeof valor === 'string') return valor.trim() !== ''
  if (Array.isArray(valor)) return valor.some((v) => temConteudo(v))
  if (typeof valor === 'object') return Object.entries(valor as Record<string, unknown>).some(([k, v]) => temConteudo(v, k))
  return true
}

function montar(chave: string, dados: unknown, salvoEm: string): RascunhoAberto | null {
  const destino = interpretarChave(chave)
  if (!destino || !dados || typeof dados !== 'object') return null
  const d = dados as Record<string, unknown>
  // Rascunho sincronizado (aparelho ou nuvem): diz se tem algo não salvo e em que registro se baseia.
  if (d.v === 2) {
    if (!destino.dia || !d.pendente || !d.conteudo || typeof d.conteudo !== 'object') return null
    const banco = d.banco as { id?: string } | null
    const destinoFinal: DestinoRascunho = banco?.id
      ? {
          ...destino,
          edicao: true,
          registroId: banco.id,
          link: destino.tipo === 'relatorio' ? `/relatorios/${banco.id}` : `/fechamento/${banco.id}/editar`,
        }
      : destino
    const conteudo = d.conteudo as Record<string, unknown>
    if (!destinoFinal.edicao && !temConteudo(conteudo)) return null
    return { ...destinoFinal, data: destino.dia, salvoEm: typeof d.salvoEm === 'string' ? d.salvoEm : salvoEm, dados: conteudo }
  }
  const data = typeof d.data === 'string' ? d.data : ''
  if (!dataValida(data) || !temConteudo(d)) return null
  return { ...destino, data, salvoEm, dados: d }
}

/** Rascunhos guardados neste aparelho. */
export function rascunhosDoAparelho(): RascunhoAberto[] {
  const lista: RascunhoAberto[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const chave = localStorage.key(i)
      if (!chave || !chave.startsWith('mapa-burger-rascunho-')) continue
      const r = lerRascunho<unknown>(chave) as unknown as Record<string, unknown> | null
      if (!r) continue
      const m = r.v === 2 ? montar(chave, r, String(r.salvoEm ?? '')) : montar(chave, r.dados, String(r.salvoEm ?? ''))
      if (m) lista.push(m)
    }
  } catch {
    // sem acesso ao armazenamento
  }
  return lista
}

/** O que foi preenchido aqui e ainda não chegou à nuvem (internet falhando): sair do sistema apagaria. */
export function rascunhosSoDesteAparelho(): RascunhoAberto[] {
  return rascunhosDoAparelho().filter((r) => {
    const local = lerRascunho<unknown>(r.chave) as unknown as { v?: number; conteudo?: Record<string, unknown>; base?: unknown } | null
    if (local?.v !== 2 || !local.conteudo) return true
    // Na nuvem, no lugar da foto vai só a assinatura dela.
    const campos = Object.entries(local.conteudo).map(([k, v]) => [k, typeof v === 'string' && v.startsWith('data:') ? assinaturaFoto(v) : v])
    return !mesmoConteudo(Object.fromEntries(campos), local.base)
  })
}

/** Rascunhos guardados na nuvem (de qualquer aparelho). Sem internet ou sem a tabela: lista vazia. */
export async function rascunhosDaNuvem(): Promise<RascunhoAberto[]> {
  try {
    const { data, error } = await supabase
      .from('rascunhos')
      .select('chave, dados, salvo_em')
      .like('chave', 'mapa-burger-rascunho-%')
      .limit(200)
    if (error || !data) return []
    return (data as { chave: string; dados: unknown; salvo_em: string }[])
      .map((r) => montar(r.chave, r.dados, r.salvo_em))
      .filter((r): r is RascunhoAberto => r !== null)
  } catch {
    return []
  }
}

/** Junta aparelho + nuvem; para a mesma chave, fica o mais recente. */
export function juntarRascunhos(...listas: RascunhoAberto[][]): RascunhoAberto[] {
  const porChave = new Map<string, RascunhoAberto>()
  for (const r of listas.flat()) {
    const atual = porChave.get(r.chave)
    if (!atual || Date.parse(r.salvoEm) > Date.parse(atual.salvoEm)) porChave.set(r.chave, r)
  }
  return [...porChave.values()].sort((a, b) => b.data.localeCompare(a.data) || b.salvoEm.localeCompare(a.salvoEm))
}

export async function listarRascunhosAbertos(): Promise<RascunhoAberto[]> {
  return juntarRascunhos(rascunhosDoAparelho(), await rascunhosDaNuvem())
}

/** Apaga o rascunho (deste aparelho e da nuvem). */
export async function descartarRascunho(chave: string): Promise<void> {
  limparRascunho(chave)
  try {
    await supabase.from('rascunhos').delete().eq('chave', chave)
  } catch {
    // sem internet: o da nuvem some quando o formulário for salvo
  }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** Total Caixa até agora de um rascunho de fechamento (para mostrar "em andamento"). */
export function caixaDoRascunho(dados: Record<string, unknown>): number {
  const lc = (dados.lc ?? {}) as Partial<DadosLC>
  const br = (dados.brendi ?? {}) as Partial<DadosBrendi>
  return calcularResultado({
    lc: {
      dinheiroAbertura: num(lc.dinheiroAbertura),
      dinheiroFechamento: num(lc.dinheiroFechamento),
      pix: num(lc.pix),
      debito: num(lc.debito),
      credito: num(lc.credito),
      consumoLoja: num(lc.consumoLoja),
      aPrazo: num(lc.aPrazo),
      ticket: num(lc.ticket),
    },
    brendi: { pix: num(br.pix), debito: num(br.debito), credito: num(br.credito), creditoOnline: num(br.creditoOnline), dinheiro: num(br.dinheiro) },
    totalLCSistema: num(dados.totalLCSistema),
    ajuste: { tipo: null, valor: 0 } as Ajuste,
  }).totalCaixa
}

/** O que já foi contado do estoque num rascunho de relatório (para mostrar "8 de 15 contados"). */
export function estoqueDoRascunho(dados: Record<string, unknown>): EstoqueItem[] {
  const itens = (dados.estoqueQuente as { itens?: unknown } | null | undefined)?.itens
  if (!Array.isArray(itens)) return []
  return (itens as Partial<EstoqueItem>[]).flatMap((i) =>
    typeof i?.produto === 'string' ? [{ produto: i.produto, quantidade: num(i.quantidade), ...(i.contado ? { contado: true as const } : {}) }] : [],
  )
}
