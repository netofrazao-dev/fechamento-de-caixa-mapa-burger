import type { Fechamento, RelatorioDiario, Turno } from '../types/fechamento'
import { calcularResultado, totalMarmitas } from './calculations'
import { conferirAvisos, conferirErros, type DiaHistorico } from './conferencia'
import type { Lugar } from './destino'
import { NOMES_PRINTS, type ConteudoFechamento, type ConteudoRelatorio } from './mesclagem'
import { normalizarFechamento, normalizarRelatorio } from './normalizacao'
import { fotoPronta } from './prints'
import { temConteudo } from './rascunhosAbertos'
import { sangriaSemMotivo } from './resumosRelatorio'

/**
 * A entrega da noite é uma tarefa só: o fechamento e o relatório são preenchidos juntos, indo e
 * voltando de um para o outro, e no fim tudo é conferido, salvo e enviado. Aqui ficam as regras
 * dessa tela (sem acesso ao banco, para poder testar).
 */

export type AbaNoite = 'fechamento' | 'relatorio' | 'enviar'

/** Cada aba tem o seu endereço (dá para abrir direto nela e recarregar sem sair do lugar). */
export const ROTAS_NOITE: Record<AbaNoite, string> = {
  fechamento: '/novo',
  relatorio: '/relatorios/novo',
  enviar: '/enviar',
}

export function abaDaRota(pathname: string): AbaNoite {
  if (pathname.startsWith(ROTAS_NOITE.enviar)) return 'enviar'
  return pathname.startsWith(ROTAS_NOITE.relatorio) ? 'relatorio' : 'fechamento'
}

export const linkDaNoite = (aba: AbaNoite, dia: string) => `${ROTAS_NOITE[aba]}?data=${dia}`

/** Nada preenchido no fechamento (só o nome e a data não contam). */
export function fechamentoVazio(c: ConteudoFechamento): boolean {
  return !temConteudo(c)
}

/** Nada lançado no relatório (os valores que vêm do fechamento não contam; os vales do dia contam). */
export function relatorioVazio(c: ConteudoRelatorio, qtdVales = 0): boolean {
  return qtdVales === 0 && !temConteudo({ ...c, aberturaCaixa: 0, fechamentoCaixa: 0, quantidadeVendida: 0 })
}

// ─── Situação de cada parte ───────────────────────────────────

export type SituacaoParte = 'buscando' | 'vazio' | 'preenchendo' | 'salvo' | 'mudou'

/** `buscando` = acabou de abrir e a nuvem ainda não respondeu (não dá para dizer que falta preencher). */
export function situacaoDaParte(p: { salvo: boolean; pendente: boolean; vazio: boolean; buscando?: boolean }): SituacaoParte {
  if (p.salvo) return p.pendente ? 'mudou' : 'salvo'
  if (!p.vazio) return 'preenchendo'
  return p.buscando ? 'buscando' : 'vazio'
}

// ─── Do fechamento para o relatório ───────────────────────────

/**
 * O que o relatório copia do fechamento do mesmo dia: abertura e fechamento do dinheiro, quem fez
 * (quando não foi outra pessoa) e, nos dias antigos, as marmitas contadas lá.
 * `f` null = não há fechamento (o relatório fica com o que já tinha); `quem` = o nome escolhido no
 * fechamento, que vale mesmo quando ele ainda está vazio.
 */
export function comValoresDoFechamento(
  c: ConteudoRelatorio,
  f: Pick<ConteudoFechamento, 'lc' | 'marmitas' | 'responsavel'> | null,
  quem: string = f?.responsavel ?? '',
): ConteudoRelatorio {
  return {
    ...c,
    aberturaCaixa: f ? f.lc.dinheiroAbertura : c.aberturaCaixa,
    fechamentoCaixa: f ? f.lc.dinheiroFechamento : c.fechamentoCaixa,
    responsavel: c.responsavel.trim() || quem.trim(),
    // Marmitas: as contadas no relatório; dias antigos, as contadas no fechamento.
    quantidadeVendida:
      c.marmitas.length > 0 ? totalMarmitas(c.marmitas) : f && f.marmitas.length > 0 ? totalMarmitas(f.marmitas) : c.quantidadeVendida,
  }
}

/** O relatório salvo ficou com valores antigos do fechamento (mudaram o fechamento depois)? */
export function valoresDesatualizados(c: ConteudoRelatorio, f: Parameters<typeof comValoresDoFechamento>[1], quem?: string): boolean {
  const novo = comValoresDoFechamento(c, f, quem)
  return (['aberturaCaixa', 'fechamentoCaixa', 'quantidadeVendida', 'responsavel'] as const).some((k) => novo[k] !== c[k])
}

// ─── Do que está na tela para o PDF ───────────────────────────

type NoBanco = { id: string; versao: string } | null

/** O fechamento da tela no formato dos PDFs (com os totais calculados). */
export function fechamentoDoConteudo(c: ConteudoFechamento, turno: Turno, banco: NoBanco): Fechamento {
  const n = normalizarFechamento({ ...c, turno })
  return {
    ...n,
    id: banco?.id ?? '',
    createdAt: banco?.versao ?? '',
    updatedAt: banco?.versao,
    suprimentoObs: n.suprimento > 0 ? n.suprimentoObs : '',
    brendiObs: n.brendiObs ?? '',
    responsavel: n.responsavel ?? '',
    resultado: calcularResultado(n),
  }
}

/** O relatório da tela no formato dos PDFs. */
export function relatorioDoConteudo(c: ConteudoRelatorio, turno: Turno, banco: NoBanco): RelatorioDiario {
  const n = normalizarRelatorio({ ...c, turno })
  return {
    ...c,
    ...n,
    turno,
    id: banco?.id ?? '',
    createdAt: '',
    updatedAt: banco?.versao ?? '',
    marmitas: n.marmitas ?? [],
    responsavel: n.responsavel ?? '',
    imagem1: fotoPronta(c.imagem1),
    imagem2: fotoPronta(c.imagem2),
  }
}

// ─── O que falta antes de enviar ──────────────────────────────

export interface ItemNoite {
  texto: string
  /** falta = não salva sem isso; confira = pode estar certo, mas pede confirmação. */
  tipo: 'falta' | 'confira'
  aba: AbaNoite
  lugar: Lugar
  /** Texto do botão que leva até o lugar. */
  acao: string
  /** Só importa na hora de enviar (quem salva no meio da noite não é perguntado). */
  soNoEnvio?: boolean
}

export interface DadosDaNoite {
  fechamento: ConteudoFechamento
  relatorio: ConteudoRelatorio
  fechamentoSalvo: boolean
  /** Tem algo que ainda não foi salvo nele. */
  fechamentoPendente: boolean
  relatorioSalvo: boolean
  relatorioPendente: boolean
  qtdVales: number
  /** Começou a preencher um vale e não tocou em "Lançar vale". */
  valePelaMetade: boolean
  /** "Hoje" para a loja. */
  hoje: string
  /** Noites anteriores, para perceber valor fora do normal. */
  recentes: DiaHistorico[]
}

/** true = o fechamento não entra ao salvar (não tem nada nele e nunca foi salvo). */
export function semFechamento(d: Pick<DadosDaNoite, 'fechamento' | 'fechamentoSalvo'>): boolean {
  return !d.fechamentoSalvo && fechamentoVazio(d.fechamento)
}

/** Tem caixa contado, mas falta o total do sistema: ainda não dá para dizer se sobrou ou faltou. */
export function faltaTotalSistema(c: ConteudoFechamento, totalCaixa: number): boolean {
  return c.totalLCSistema === 0 && totalCaixa > 0
}

/** O que falta preencher ou conferir antes de salvar e enviar, na ordem em que aparece na tela. */
export function pendenciasDaNoite(d: DadosDaNoite): ItemNoite[] {
  const { fechamento: f, relatorio: r } = d
  const semCaixa = semFechamento(d)
  const semRelatorio = !d.relatorioSalvo && relatorioVazio(r, d.qtdVales)
  if (semCaixa && semRelatorio && !d.valePelaMetade) {
    return [{ tipo: 'falta', texto: 'Ainda não tem nada preenchido. Comece pelo fechamento do caixa.', aba: 'fechamento', lugar: 'lc', acao: 'Preencher' }]
  }

  const itens: ItemNoite[] = []
  // O que já foi conferido e salvo não é cobrado de novo.
  const salvarFechamento = !semCaixa && (!d.fechamentoSalvo || d.fechamentoPendente)
  const salvarRelatorio = !d.relatorioSalvo || d.relatorioPendente
  // Quem já foi salvo sem nome (antes de marcar quem fechou) continua podendo ser corrigido.
  const faltaNome = semCaixa ? !d.relatorioSalvo && !r.responsavel.trim() && !f.responsavel.trim() : !d.fechamentoSalvo && !f.responsavel.trim()
  if (faltaNome) itens.push({ tipo: 'falta', texto: 'Falta dizer quem está fechando o caixa.', aba: 'enviar', lugar: 'quem-enviar', acao: 'Escolher' })

  if (semCaixa) {
    itens.push({
      tipo: 'confira',
      soNoEnvio: true,
      texto: 'O fechamento do caixa está vazio. Do jeito que está, só o relatório é salvo e enviado.',
      aba: 'fechamento',
      lugar: 'lc',
      acao: 'Preencher',
    })
  } else {
    if (salvarFechamento) {
      const input = normalizarFechamento({ ...f, turno: 'noite' })
      for (const e of conferirErros({ ...f, turno: 'noite' })) itens.push({ tipo: 'falta', ...e, aba: 'fechamento', acao: 'Arrumar' })
      for (const a of conferirAvisos(input, calcularResultado(input), d.hoje, d.recentes)) {
        itens.push({ tipo: 'confira', ...a, aba: 'fechamento', acao: 'Conferir' })
      }
    }
    // Relatórios antigos têm os prints neles mesmos.
    if (!r.imagem1 && !r.imagem2) {
      const faltam = (['imagem1', 'imagem2'] as const).filter((k) => !f[k])
      if (faltam.length > 0) {
        const texto = faltam.length === 2 ? 'Sem os dois prints (monitor LC e resumo Brendi).' : `Sem o ${NOMES_PRINTS[faltam[0]]}.`
        itens.push({ tipo: 'confira', soNoEnvio: true, texto, aba: 'enviar', lugar: 'prints-enviar', acao: 'Colocar' })
      }
    }
  }

  if (salvarRelatorio && sangriaSemMotivo(r.sangrias)) {
    itens.push({
      tipo: 'falta',
      texto: 'Toda sangria (compra, pagamento ou PIX) com valor precisa ter um motivo escrito.',
      aba: 'relatorio',
      lugar: 'sangrias',
      acao: 'Arrumar',
    })
  }
  if (d.valePelaMetade) {
    itens.push({
      tipo: 'confira',
      texto: 'Tem um vale preenchido que ainda não foi lançado: sem tocar em "Lançar vale", ele não entra.',
      aba: 'relatorio',
      lugar: 'sangrias',
      acao: 'Ver',
    })
  }
  if (semRelatorio && !d.valePelaMetade) {
    itens.push({
      tipo: 'confira',
      soNoEnvio: true,
      texto: 'O relatório está vazio: nenhum consumo, sangria, vale ou estoque foi lançado.',
      aba: 'relatorio',
      lugar: 'consumo',
      acao: 'Preencher',
    })
  }
  return itens
}
