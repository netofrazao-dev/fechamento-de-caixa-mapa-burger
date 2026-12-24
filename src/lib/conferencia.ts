/**
 * Conferências do fechamento antes de salvar.
 * - erros: impedem salvar.
 * - avisos: aparecem para a pessoa confirmar ("está certo, salvar").
 * Cada item diz também em que parte da tela se arruma (a tela da noite leva até lá).
 */
import type { DadosBrendi, DadosLC, NovoFechamentoInput, ResultadoCalculado } from '../types/fechamento'
import { calcularResultado, formatarMoeda } from './calculations'
import { dataValida } from './vales'
import { formatarDataBr } from './datas'

/** Diferença a partir da qual pedimos uma observação explicando. */
export const DIFERENCA_RELEVANTE = 20

/** Parte do fechamento onde se arruma o que foi encontrado. */
export type LugarFechamento = 'data' | 'lc' | 'suprimento' | 'brendi' | 'conferencia' | 'vendas'

export interface ItemConferencia {
  texto: string
  lugar: LugarFechamento
}

const textos = (itens: ItemConferencia[]) => itens.map((i) => i.texto)

export function conferirErros(input: NovoFechamentoInput): ItemConferencia[] {
  const erros: ItemConferencia[] = []
  if (!dataValida(input.data)) erros.push({ texto: 'Informe uma data válida.', lugar: 'data' })
  if (input.sangrias.some((s) => s.valor > 0 && !s.motivo.trim())) {
    erros.push({ texto: 'Toda sangria com valor precisa ter um motivo escrito.', lugar: 'brendi' })
  }
  if (input.ajuste.tipo && input.ajuste.valor > 0 && !input.observacoes.trim()) {
    erros.push({ texto: 'Quando há ajuste manual, escreva uma observação explicando o motivo.', lugar: 'conferencia' })
  }
  if (input.observacoes.length > 2000) erros.push({ texto: 'As observações passam de 2000 letras.', lugar: 'conferencia' })
  if (input.suprimento > 0 && !input.suprimentoObs.trim()) {
    erros.push({ texto: 'O suprimento precisa de uma observação (de onde veio o dinheiro colocado no caixa).', lugar: 'suprimento' })
  }
  return erros
}

export function errosFechamento(input: NovoFechamentoInput): string[] {
  return textos(conferirErros(input))
}

/** Dias recentes, usados para perceber valor fora do normal. */
export interface DiaHistorico {
  lc: DadosLC
  brendi: DadosBrendi
  totalLCSistema: number
  totalVendasLC?: number
}

/** Precisa de pelo menos tantos dias de histórico para comparar. */
export const MINIMO_DIAS_HISTORICO = 5

// novo = campo que começou a ser preenchido agora: zerado nos dias antigos não quer dizer "campo errado".
const CAMPOS: { rotulo: string; valor: (d: DiaHistorico) => number; novo?: boolean; lugar: LugarFechamento }[] = [
  { rotulo: 'Dinheiro no fechamento', valor: (d) => d.lc.dinheiroFechamento, lugar: 'lc' },
  { rotulo: 'PIX (LC)', valor: (d) => d.lc.pix, lugar: 'lc' },
  { rotulo: 'Débito (LC)', valor: (d) => d.lc.debito, lugar: 'lc' },
  { rotulo: 'Crédito (LC)', valor: (d) => d.lc.credito, lugar: 'lc' },
  { rotulo: 'Consumo da loja', valor: (d) => d.lc.consumoLoja, lugar: 'lc' },
  { rotulo: 'A prazo', valor: (d) => d.lc.aPrazo, lugar: 'lc' },
  { rotulo: 'Ticket', valor: (d) => d.lc.ticket, lugar: 'lc' },
  { rotulo: 'PIX (Brendi)', valor: (d) => d.brendi.pix, lugar: 'brendi' },
  { rotulo: 'Débito (Brendi)', valor: (d) => d.brendi.debito, lugar: 'brendi' },
  { rotulo: 'Crédito (Brendi)', valor: (d) => d.brendi.credito, lugar: 'brendi' },
  { rotulo: 'Crédito online (Brendi)', valor: (d) => d.brendi.creditoOnline, lugar: 'brendi' },
  { rotulo: 'Dinheiro do Brendi', valor: (d) => d.brendi.dinheiro, lugar: 'brendi' },
  { rotulo: 'Total LC Sistema', valor: (d) => d.totalLCSistema, lugar: 'conferencia' },
  { rotulo: 'Total de vendas (LC)', valor: (d) => d.totalVendasLC ?? 0, novo: true, lugar: 'vendas' },
]

/** Valor mínimo para avisar (abaixo disso, mesmo que pareça alto, não incomoda). */
const VALOR_MINIMO_AVISO = 1000

function mediana(valores: number[]): number {
  const v = [...valores].sort((a, b) => a - b)
  if (v.length === 0) return 0
  const meio = Math.floor(v.length / 2)
  return v.length % 2 ? v[meio] : (v[meio - 1] + v[meio]) / 2
}

/**
 * Valor que foge muito do normal dos últimos dias (ex.: "15050" em vez de "150,50",
 * ou valor digitado no campo errado). Só avisa: a pessoa confirma se estiver certo.
 */
export function avisosValoresFora(input: DiaHistorico, historico: DiaHistorico[]): string[] {
  return textos(conferirValoresFora(input, historico))
}

function conferirValoresFora(input: DiaHistorico, historico: DiaHistorico[]): ItemConferencia[] {
  if (historico.length < MINIMO_DIAS_HISTORICO) return []
  const avisos: ItemConferencia[] = []
  const n = historico.length
  for (const campo of CAMPOS) {
    const atual = campo.valor(input)
    if (!(atual > 0)) continue
    const maior = Math.max(...historico.map(campo.valor), 0)
    if (campo.novo && maior === 0) continue
    if (atual <= Math.max(3 * maior, VALOR_MINIMO_AVISO)) continue
    avisos.push({
      lugar: campo.lugar,
      texto:
        maior > 0
          ? `${campo.rotulo}: ${formatarMoeda(atual)} é bem mais que o normal (no máximo ${formatarMoeda(maior)} nos últimos ${n} dias). ` +
            'Confira se não sobrou um zero ou faltou a vírgula.'
          : `${campo.rotulo}: ${formatarMoeda(atual)}, mas esse campo ficou zerado nos últimos ${n} dias. Confira se o valor está no campo certo.`,
    })
  }
  if (avisos.length === 0) {
    const total = calcularResultado({ lc: input.lc, brendi: input.brendi, totalLCSistema: input.totalLCSistema, ajuste: { tipo: null, valor: 0 } }).totalCaixa
    const normal = mediana(historico.map((d) => calcularResultado({ ...d, ajuste: { tipo: null, valor: 0 } }).totalCaixa))
    if (normal > 0 && total > Math.max(3 * normal, VALOR_MINIMO_AVISO)) {
      avisos.push({
        lugar: 'lc',
        texto:
          `O Total Caixa (${formatarMoeda(total)}) está bem acima do normal (os últimos dias ficaram perto de ${formatarMoeda(normal)}). ` +
          'Confira se algum valor não foi digitado errado.',
      })
    }
  }
  return avisos
}

export function avisosFechamento(
  input: NovoFechamentoInput,
  resultado: ResultadoCalculado,
  hoje: string,
  historico: DiaHistorico[] = [],
): string[] {
  return textos(conferirAvisos(input, resultado, hoje, historico))
}

export function conferirAvisos(
  input: NovoFechamentoInput,
  resultado: ResultadoCalculado,
  hoje: string,
  historico: DiaHistorico[] = [],
): ItemConferencia[] {
  const avisos: ItemConferencia[] = []
  if (!dataValida(input.data)) return avisos

  if (input.data > hoje) {
    avisos.push({ texto: `A data (${formatarDataBr(input.data)}) está no futuro.`, lugar: 'data' })
  } else if (input.data !== hoje) {
    avisos.push({ texto: `Este fechamento é de ${formatarDataBr(input.data)}, não de hoje. Confira a data.`, lugar: 'data' })
  }
  if (resultado.totalCaixa === 0) {
    avisos.push({ texto: 'Nenhum valor do caixa foi preenchido (Total Caixa está R$ 0,00).', lugar: 'lc' })
  }
  const semSistema = input.totalLCSistema === 0 && resultado.totalCaixa > 0
  if (semSistema) {
    avisos.push({ texto: 'O "Total LC Sistema" está zerado. Ele vem do computador do LC e é usado na conferência.', lugar: 'conferencia' })
  }
  if (!(input.totalVendasLC > 0) && resultado.totalCaixa > 0) {
    avisos.push({
      texto: 'O "Total de vendas" do LC está zerado. Ele vem do computador do LC e é usado no total de vendas do dia.',
      lugar: 'vendas',
    })
  }
  // Sem o total do sistema a diferença ainda não quer dizer nada (o aviso acima já pede o valor).
  if (!semSistema && Math.abs(resultado.diferencaFinal) >= DIFERENCA_RELEVANTE && !input.observacoes.trim()) {
    const tipo = resultado.diferencaFinal > 0 ? 'sobrando' : 'faltando'
    avisos.push({
      texto:
        `O caixa está ${tipo} ${formatarMoeda(Math.abs(resultado.diferencaFinal))}. ` +
        'Vale escrever uma observação explicando (fica no histórico e no PDF).',
      lugar: 'conferencia',
    })
  }
  if (input.ajuste.tipo && input.ajuste.valor === 0) {
    avisos.push({ texto: 'Você marcou ajuste manual, mas o valor do ajuste está zerado.', lugar: 'conferencia' })
  }
  avisos.push(...conferirValoresFora(input, historico))
  return avisos
}
