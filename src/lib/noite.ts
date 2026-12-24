import type { Fechamento, RelatorioDiario, Turno } from '../types/fechamento'
import { calcularResultado, totalMarmitas } from './calculations'
import { conferirAvisos, conferirErros, type DiaHistorico } from './conferencia'
import { diaDaSemana, formatarDiaMes, somarDias } from './datas'
import type { Lugar } from './destino'
import { montarLinhasEstoque, progressoEstoque } from './estoque'
import { NOMES_PRINTS, type ConteudoFechamento, type ConteudoRelatorio } from './mesclagem'
import { normalizarFechamento, normalizarRelatorio } from './normalizacao'
import { fotoPronta } from './prints'
import { temConteudo, type RascunhoAberto, type TipoRascunhoAberto } from './rascunhosAbertos'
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

/** Contagem das bebidas em tela cheia (feita para o celular): abre por cima da noite. */
export const ROTA_ESTOQUE = '/estoque'
export const linkDoEstoque = (dia: string) => `${ROTA_ESTOQUE}?data=${dia}`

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
  /** Produtos que entram na contagem do estoque (null = ainda não sabe quais são). */
  produtosEstoque?: string[] | null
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
  } else if (d.produtosEstoque && r.data >= d.hoje) {
    // Numa noite que já passou não dá mais para contar.
    const { contados, faltam } = progressoEstoque(montarLinhasEstoque(r.estoqueQuente.itens, d.produtosEstoque))
    if (faltam.length > 0) {
      itens.push({
        tipo: 'confira',
        soNoEnvio: true,
        texto: contados === 0 ? 'O estoque ainda não foi contado.' : `Falta contar no estoque: ${listarAlguns(faltam)}.`,
        aba: 'relatorio',
        lugar: 'estoque',
        acao: 'Contar',
      })
    }
  }
  return itens
}

/** "Coca 1L, Sprite, Monster e mais 4". */
function listarAlguns(nomes: string[], max = 3): string {
  if (nomes.length <= max + 1) return nomes.join(', ')
  return `${nomes.slice(0, max).join(', ')} e mais ${nomes.length - max}`
}

// ─── Noites que ficaram por terminar ──────────────────────────

export interface NoitePorTerminar {
  dia: string
  texto: string
  link: string
  acao: string
  /** Não tem nada dessa noite, nem começado: a loja pode não ter aberto. */
  semNada: boolean
}

type DiaETurno = { data: string; turno?: Turno }

/** Rascunho mais velho que isso não é lembrado no início (o dia continua na lista de dias sem fechamento). */
const DIAS_LEMBRADOS = 14

/**
 * O que ficou por terminar nas noites anteriores, da mais nova para a mais velha. Como tudo fica
 * guardado sozinho, alguém pode preencher a noite e ir embora sem tocar em enviar: isso é diferente
 * de não ter feito nada (que só é lembrado no dia seguinte).
 */
export function noitesPorTerminar(p: {
  ontem: string
  fechamentos: DiaETurno[]
  relatorios: DiaETurno[]
  rascunhos: Pick<RascunhoAberto, 'tipo' | 'data' | 'turno' | 'edicao'>[]
}): NoitePorTerminar[] {
  const { ontem } = p
  const desde = somarDias(ontem, -DIAS_LEMBRADOS)
  const daNoite = (x: DiaETurno) => x.turno === 'noite'
  const comecados = p.rascunhos.filter((r) => daNoite(r) && !r.edicao && r.data >= desde && r.data <= ontem)
  const dias = [...new Set([ontem, ...comecados.map((r) => r.data)])].sort().reverse()

  return dias.flatMap((dia) => {
    const salvo = (lista: DiaETurno[]) => lista.some((x) => x.data === dia && daNoite(x))
    const comecou = (tipo: TipoRascunhoAberto) => comecados.some((r) => r.data === dia && r.tipo === tipo)
    const semana = diaDaSemana(dia)
    const nome = `${dia === ontem ? 'Ontem' : semana.charAt(0).toUpperCase() + semana.slice(1)} (${formatarDiaMes(dia)})`
    const item = (texto: string, aba: AbaNoite, acao: string, semNada = false) => [{ dia, texto: `${nome}${texto}`, link: linkDaNoite(aba, dia), acao, semNada }]

    if (!salvo(p.fechamentos)) {
      if (comecou('fechamento')) return item(': a noite foi preenchida, mas não foi salva nem enviada.', 'enviar', 'Terminar')
      if (comecou('relatorio')) return item(' ficou sem fechamento: só o relatório foi começado.', 'fechamento', 'Terminar')
      return dia === ontem ? item(' ficou sem fechamento.', 'fechamento', 'Lançar', true) : []
    }
    if (salvo(p.relatorios)) return []
    if (comecou('relatorio')) return item(': o relatório foi preenchido, mas não foi salvo.', 'enviar', 'Terminar')
    return dia === ontem ? item(' ficou sem relatório.', 'relatorio', 'Fazer o relatório') : []
  })
}
