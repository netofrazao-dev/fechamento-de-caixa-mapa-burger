/**
 * Textos e contas dos relatórios em linguagem simples (pra quem não usa o
 * sistema no dia a dia entender: patrões, contador).
 */
import type { Fechamento, StatusFechamento } from '../types/fechamento'
import { formatarMoeda } from './calculations'
import { somarValores } from './vales'

export interface ItemPagamento {
  rotulo: string
  valor: number
}

/**
 * De onde veio o total do caixa (LC + Brendi), por forma de pagamento.
 * A soma dos itens é exatamente o Total Caixa. Itens zerados não aparecem.
 */
export function formasDePagamento(fechamentos: Fechamento[]): ItemPagamento[] {
  const soma = (f: (x: Fechamento) => number) => somarValores(fechamentos.map(f))
  const itens: ItemPagamento[] = [
    { rotulo: 'Dinheiro na gaveta', valor: soma((f) => f.lc.dinheiroFechamento) },
    { rotulo: 'PIX', valor: soma((f) => f.lc.pix + f.brendi.pix) },
    { rotulo: 'Cartão de débito', valor: soma((f) => f.lc.debito + f.brendi.debito) },
    { rotulo: 'Cartão de crédito', valor: soma((f) => f.lc.credito + f.brendi.credito) },
    { rotulo: 'Crédito online (Brendi)', valor: soma((f) => f.brendi.creditoOnline) },
    { rotulo: 'Ticket / vale-refeição', valor: soma((f) => f.lc.ticket) },
    { rotulo: 'Consumo da loja', valor: soma((f) => f.lc.consumoLoja) },
    { rotulo: 'A prazo (fiado)', valor: soma((f) => f.lc.aPrazo) },
  ]
  return itens.filter((i) => i.valor > 0).sort((a, b) => b.valor - a.valor)
}

/**
 * Explica o "Dinheiro na gaveta": é o que foi contado no fechamento, então já tem
 * o troco de abertura e o dinheiro do Brendi dentro, e já está sem o que saiu em
 * sangrias. Por isso o total do caixa não é "vendas". Null se não há o que explicar.
 */
export function notaDinheiroGaveta(fechamentos: Fechamento[]): string | null {
  const abertura = somarValores(fechamentos.map((f) => f.lc.dinheiroAbertura))
  const brendi = somarValores(fechamentos.map((f) => f.brendi.dinheiro))
  const dentro = [
    abertura > 0 ? `o troco de abertura (${formatarMoeda(abertura)})` : '',
    brendi > 0 ? `o dinheiro recebido pelo Brendi (${formatarMoeda(brendi)})` : '',
  ].filter(Boolean)
  if (dentro.length === 0) return null
  return `Dinheiro na gaveta é o que foi contado no fechamento: já inclui ${dentro.join(' e ')}, e já está sem o que saiu em sangrias.`
}

export function statusPorDiferenca(diferenca: number): StatusFechamento {
  if (Math.abs(diferenca) < 0.005) return 'fechou'
  return diferenca > 0 ? 'sobrou' : 'faltou'
}

/** Título e frase explicando o resultado do caixa. */
export function situacaoDoCaixa(diferencaFinal: number, ajusteAplicado = 0): {
  status: StatusFechamento
  titulo: string
  frase: string
} {
  const status = statusPorDiferenca(diferencaFinal)
  const valor = formatarMoeda(Math.abs(diferencaFinal))
  const ajuste =
    Math.abs(ajusteAplicado) >= 0.005
      ? ` (já considerando o ajuste manual de ${ajusteAplicado > 0 ? '+' : '-'}${formatarMoeda(Math.abs(ajusteAplicado))})`
      : ''
  if (status === 'fechou') {
    return {
      status,
      titulo: 'CAIXA FECHOU CERTINHO',
      frase: `O dinheiro contado bate com o que foi registrado no sistema${ajuste}.`,
    }
  }
  if (status === 'sobrou') {
    return {
      status,
      titulo: `SOBROU ${valor}`,
      frase: `O caixa contado ficou ${valor} acima do registrado no sistema${ajuste}.`,
    }
  }
  return {
    status,
    titulo: `FALTOU ${valor}`,
    frase: `O caixa contado ficou ${valor} abaixo do registrado no sistema${ajuste}.`,
  }
}

function diaMes(iso: string): string {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

/** Frases do resumo do mês. */
export function resumoDoMes(params: {
  dias: { data: string; totalCaixaDia: number; diferencaFinalDia: number }[]
  diasSemFechamento: number
  totalMarmitas: number
  /** "o mês" (padrão) ou "a semana" — usado nas frases. */
  periodo?: 'o mês' | 'a semana'
}): string[] {
  const { dias, diasSemFechamento, totalMarmitas, periodo = 'o mês' } = params
  if (dias.length === 0) return ['Nenhum fechamento de caixa registrado neste mês.']
  const fechou = dias.filter((d) => statusPorDiferenca(d.diferencaFinalDia) === 'fechou').length
  const sobrou = dias.filter((d) => statusPorDiferenca(d.diferencaFinalDia) === 'sobrou').length
  const faltou = dias.length - fechou - sobrou
  const diferenca = somarValores(dias.map((d) => d.diferencaFinalDia))
  const maior = [...dias].sort((a, b) => b.totalCaixaDia - a.totalCaixaDia)[0]
  const menor = [...dias].sort((a, b) => a.totalCaixaDia - b.totalCaixaDia)[0]

  const frases = [
    // Sem somar o total do caixa do período: o dinheiro contado tem o troco de abertura dentro (não é "vendas").
    `${dias.length} dia(s) com fechamento: o caixa fechou certinho em ${fechou}, sobrou em ${sobrou} e faltou em ${faltou}.`,
    statusPorDiferenca(diferenca) === 'fechou'
      ? `Somando ${periodo}, as diferenças se compensaram: saldo zero.`
      : `Somando ${periodo}, ${diferenca > 0 ? 'sobraram' : 'faltaram'} ${formatarMoeda(Math.abs(diferenca))} no total.`,
  ]
  if (dias.length > 1) {
    frases.push(
      `Maior total no caixa: ${diaMes(maior.data)} (${formatarMoeda(maior.totalCaixaDia)}). ` +
        `Menor: ${diaMes(menor.data)} (${formatarMoeda(menor.totalCaixaDia)}).`,
    )
  }
  if (totalMarmitas > 0) {
    frases.push(`Marmitas vendidas: ${totalMarmitas} (média de ${Math.round(totalMarmitas / dias.length)} por dia).`)
  }
  if (diasSemFechamento > 0) frases.push(`Atenção: ${diasSemFechamento} dia(s) sem fechamento registrado.`)
  return frases
}
