import type {
  Ajuste,
  DadosBrendi,
  DadosLC,
  ResultadoCalculado,
  StatusFechamento,
} from '../types/fechamento'

/**
 * Lógica oficial de cálculo do fechamento de caixa do Mapa Burger.
 * Esta é a fonte de verdade — nenhum outro lugar do sistema deve
 * recalcular esses valores de forma diferente.
 *
 * Regras importantes:
 * - Dinheiro de abertura (LC) é só informativo, NÃO entra no Total LC.
 * - Sangria é só informativa, NÃO entra no Total LC (soma nem subtrai).
 * - Dinheiro Brendi NÃO entra no Total Brendi, mas entra no Total Sistema.
 */

/** Total LC = soma de tudo que foi apurado no LC, exceto abertura. */
export function calcularTotalLC(lc: DadosLC): number {
  return round2(
    lc.dinheiroFechamento +
      lc.pix +
      lc.debito +
      lc.credito +
      lc.consumoLoja +
      lc.aPrazo +
      lc.ticket,
  )
}

/** Total Brendi = soma de tudo do Brendi, exceto o dinheiro. */
export function calcularTotalBrendi(brendi: DadosBrendi): number {
  return round2(brendi.pix + brendi.debito + brendi.credito + brendi.creditoOnline)
}

/** Total Caixa = Total LC + Total Brendi. */
export function calcularTotalCaixa(totalLC: number, totalBrendi: number): number {
  return round2(totalLC + totalBrendi)
}

/**
 * Total Sistema = Total LC Sistema (digitado manualmente) + Total Brendi
 * + Dinheiro Brendi. É aqui que o dinheiro do Brendi entra no cálculo.
 */
export function calcularTotalSistema(
  totalLCSistema: number,
  totalBrendi: number,
  dinheiroBrendi: number,
): number {
  return round2(totalLCSistema + totalBrendi + dinheiroBrendi)
}

/** Diferença original = Total Caixa - Total Sistema. */
export function calcularDiferencaOriginal(totalCaixa: number, totalSistema: number): number {
  return round2(totalCaixa - totalSistema)
}

/** Transforma o ajuste (tipo + valor) num número com sinal. */
export function calcularAjusteAplicado(ajuste: Ajuste): number {
  if (!ajuste.tipo || !ajuste.valor) return 0
  const valorAbs = Math.abs(ajuste.valor)
  return ajuste.tipo === 'adicionar' ? round2(valorAbs) : round2(-valorAbs)
}

/** Diferença final = Diferença original + Ajuste aplicado. */
export function calcularDiferencaFinal(diferencaOriginal: number, ajusteAplicado: number): number {
  return round2(diferencaOriginal + ajusteAplicado)
}

/** Status final a partir da diferença final (com tolerância de 1 centavo). */
export function calcularStatus(diferencaFinal: number): StatusFechamento {
  if (Math.abs(diferencaFinal) < 0.005) return 'fechou'
  return diferencaFinal > 0 ? 'sobrou' : 'faltou'
}

/**
 * Roda a cadeia completa de cálculo e devolve todos os valores
 * intermediários e o resultado final — usado tanto no formulário
 * (ao vivo, enquanto o usuário digita) quanto ao salvar no banco.
 */
export function calcularResultado(params: {
  lc: DadosLC
  brendi: DadosBrendi
  totalLCSistema: number
  ajuste: Ajuste
}): ResultadoCalculado {
  const { lc, brendi, totalLCSistema, ajuste } = params

  const totalLC = calcularTotalLC(lc)
  const totalBrendi = calcularTotalBrendi(brendi)
  const totalCaixa = calcularTotalCaixa(totalLC, totalBrendi)
  const totalSistema = calcularTotalSistema(totalLCSistema, totalBrendi, brendi.dinheiro)
  const diferencaOriginal = calcularDiferencaOriginal(totalCaixa, totalSistema)
  const ajusteAplicado = calcularAjusteAplicado(ajuste)
  const diferencaFinal = calcularDiferencaFinal(diferencaOriginal, ajusteAplicado)
  const status = calcularStatus(diferencaFinal)

  return {
    totalLC,
    totalBrendi,
    totalCaixa,
    totalSistema,
    diferencaOriginal,
    ajusteAplicado,
    diferencaFinal,
    status,
  }
}

function round2(n: number): number {
  const r = Math.round((n + Number.EPSILON) * 100) / 100
  return r === 0 ? 0 : r // sem "-0"
}

/** "R$ 1.234,50". Valor inválido vira R$ 0,00; "-0" não aparece como "-R$ 0,00". */
export function formatarMoeda(valor: number): string {
  const v = Number.isFinite(valor) && valor !== 0 ? valor : 0
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/**
 * Vendas do Brendi = todos os valores do Brendi, COM o dinheiro (no Brendi tudo é venda).
 * É diferente do Total Brendi, que deixa o dinheiro de fora por causa da conta do caixa.
 */
export function vendasDoBrendi(brendi: DadosBrendi): number {
  return round2(calcularTotalBrendi(brendi) + brendi.dinheiro)
}

/**
 * Total de vendas do dia = "Total de vendas" que o LC mostra (ele já desconta abertura
 * e o resto) + vendas do Brendi (com o dinheiro).
 * Null quando o total de vendas do LC não foi informado (fechamentos antigos).
 */
export function totalVendasDoDia(f: { totalVendasLC?: number; brendi: DadosBrendi }): number | null {
  const lc = Number(f.totalVendasLC) || 0
  if (lc <= 0) return null
  return round2(lc + vendasDoBrendi(f.brendi))
}

/** Soma as quantidades de todos os pratos contados num fechamento. */
export function totalMarmitas(itens: { quantidade: number }[]): number {
  return itens.reduce((acc, m) => acc + (m.quantidade || 0), 0)
}

/**
 * As marmitas passaram a ser contadas no relatório do dia. Para os resumos e PDFs,
 * cada fechamento usa a contagem do relatório do mesmo dia E turno; nos dias antigos
 * (relatório sem contagem) continua valendo a que foi feita no fechamento.
 * (Sem turno = manhã. O turno da noite não conta marmitas.)
 */
export function comMarmitasDoRelatorio<
  F extends { data: string; turno?: 'manha' | 'noite'; marmitas: { prato: string; quantidade: number }[] },
>(fechamentos: F[], relatorios: { data: string; turno?: 'manha' | 'noite'; marmitas?: { prato: string; quantidade: number }[] }[]): F[] {
  const chave = (data: string, turno?: string) => `${data}|${turno === 'noite' ? 'noite' : 'manha'}`
  const porDia = new Map<string, { prato: string; quantidade: number }[]>()
  for (const r of relatorios) if (r.marmitas && r.marmitas.length > 0) porDia.set(chave(r.data, r.turno), r.marmitas)
  return fechamentos.map((f) => {
    const doRelatorio = porDia.get(chave(f.data, f.turno))
    return doRelatorio ? { ...f, marmitas: doRelatorio } : f
  })
}

/** Soma as vendas de cada prato entre vários fechamentos, do mais vendido pro menos vendido. */
export function agregarVendasPorPrato(fechamentos: { marmitas: { prato: string; quantidade: number }[] }[]): [string, number][] {
  const mapa = new Map<string, number>()
  for (const f of fechamentos) {
    for (const m of f.marmitas) {
      mapa.set(m.prato, (mapa.get(m.prato) ?? 0) + m.quantidade)
    }
  }
  return Array.from(mapa.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

export const STATUS_LABEL: Record<StatusFechamento, string> = {
  fechou: 'CAIXA FECHOU',
  sobrou: 'SOBROU DINHEIRO',
  faltou: 'FALTOU DINHEIRO',
}

export const STATUS_COLOR: Record<StatusFechamento, string> = {
  fechou: 'text-green-800 bg-green-50 border-green-300 dark:text-green-300 dark:bg-green-950/50 dark:border-green-800',
  sobrou: 'text-blue-800 bg-blue-50 border-blue-300 dark:text-blue-300 dark:bg-blue-950/50 dark:border-blue-800',
  faltou: 'text-red-800 bg-red-50 border-red-300 dark:text-red-300 dark:bg-red-950/50 dark:border-red-800',
}

/** No lugar do resultado, enquanto o total do sistema não foi preenchido. */
export const FALTA_SISTEMA = {
  texto: 'Falta o Total LC Sistema para saber se o caixa fechou.',
  cor: 'border-dashed border-gray-300 text-gray-600 dark:border-gray-700 dark:text-gray-300',
}
