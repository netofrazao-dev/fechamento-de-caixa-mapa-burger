import type { ConsumoItem, EstoqueItem, Fechamento, RelatorioDiario } from '../types/fechamento'
import { FALTA_SISTEMA, formatarMoeda, vendasDoBrendi } from './calculations'
import { diaDaSemana, formatarDataBr } from './datas'
import { montarLinhasEstoque } from './estoque'
import { formasDePagamento, resumoDoDia, ROTULO_DINHEIRO_CAIXA, situacaoDoCaixa } from './relatorioResumo'
import { tipoDaSangria, type ValeDaSangria } from './sangrias'
import { maiuscula } from './texto'
import { somarValores } from './vales'

interface ParamsMensagem {
  relatorio: RelatorioDiario
  fechamentos: Fechamento[]
  /** Vales do dia (são sangrias: saíram do caixa). */
  vales?: ValeDaSangria[]
  /** Bebidas que entram na contagem, para dizer o que não foi contado (null = só o que foi contado). */
  produtosEstoque?: string[] | null
  /** O total do sistema ainda não foi preenchido: não dá para dizer se o caixa fechou. */
  faltaSistema?: boolean
}

/**
 * O relatório do dia escrito, para copiar e colar no WhatsApp. É mandado junto com o PDF (que tem
 * também os prints e a conferência detalhada) e tem os mesmos números. *Assim* fica em negrito lá.
 */
export function mensagemDoDia({ relatorio: rel, fechamentos, vales = [], produtosEstoque = null, faltaSistema = false }: ParamsMensagem): string {
  const dia = resumoDoDia(rel, fechamentos, vales)
  const soma = (valor: (f: Fechamento) => number) => formatarMoeda(somarValores(fechamentos.map(valor)))
  const { status, titulo } = situacaoDoCaixa(dia.diferenca)
  const outrasFormas = formasDePagamento(fechamentos).filter((i) => i.rotulo !== ROTULO_DINHEIRO_CAIXA)
  const marmitas = dia.marmitas || rel.quantidadeVendida

  return juntar([
    [
      '*MAPA BURGER*',
      `*${rel.turno === 'noite' ? 'Relatório da noite' : 'Relatório do dia'}*`,
      `${maiuscula(diaDaSemana(rel.data))}, ${formatarDataBr(rel.data)}`,
      ...fechamentos.filter((f) => f.responsavel).map((f) => `Caixa fechado por ${f.responsavel}`),
      ...(dia.outroAutor ? [`Relatório feito por ${dia.outroAutor}`] : []),
    ],
    fechamentos.length === 0
      ? ['*SEM FECHAMENTO DE CAIXA*', 'O fechamento de caixa deste dia não foi salvo no sistema.']
      : [
          faltaSistema ? FALTA_SISTEMA.texto : `*${status === 'fechou' ? titulo : `${titulo} NO CAIXA`}*`,
          ...(dia.ajuste ? [`Já com o ajuste manual de ${dia.ajuste > 0 ? '+' : '-'}${formatarMoeda(Math.abs(dia.ajuste))}`] : []),
          `Total do caixa: ${soma((f) => f.resultado.totalCaixa)}`,
          ...(faltaSistema ? [] : [`Total do sistema: ${soma((f) => f.resultado.totalSistema)}`]),
          ...fechamentos.flatMap((f) => [
            ...(f.observacoes.trim() ? [`Observação: ${f.observacoes.trim()}`] : []),
            ...(f.brendiObs.trim() ? [`Observação do Brendi: ${f.brendiObs.trim()}`] : []),
          ]),
        ],
    dia.vendas === null
      ? []
      : [`*Total de vendas: ${formatarMoeda(dia.vendas)}*`, `LC: ${soma((f) => f.totalVendasLC)}`, `Brendi: ${soma((f) => vendasDoBrendi(f.brendi))}`],
    fechamentos.length > 0
      ? [
          '*Dinheiro no caixa*',
          `Abertura: ${soma((f) => f.lc.dinheiroAbertura)}`,
          ...fechamentos.filter((f) => f.suprimento > 0).map((f) => `Suprimento: ${formatarMoeda(f.suprimento)}${f.suprimentoObs ? ` (${f.suprimentoObs})` : ''}`),
          `Fechamento: ${soma((f) => f.lc.dinheiroFechamento)}`,
        ]
      : // Relatórios antigos tinham esses valores digitados neles.
        rel.aberturaCaixa || rel.fechamentoCaixa
        ? ['*Dinheiro no caixa*', `Abertura: ${formatarMoeda(rel.aberturaCaixa)}`, `Fechamento: ${formatarMoeda(rel.fechamentoCaixa)}`]
        : [],
    outrasFormas.length > 0 ? ['*Outras formas de pagamento*', ...outrasFormas.map((i) => `${i.rotulo}: ${formatarMoeda(i.valor)}`)] : [],
    // Só nos dias antigos da manhã.
    marmitas > 0 ? [`*Marmitas vendidas: ${marmitas}*`, ...dia.pratos.map(([prato, quantidade]) => `- ${prato}: ${quantidade}`)] : [],
    rel.estragou.length > 0 ? ['*Estragou*', ...rel.estragou.map((x) => `- ${x}`)] : [],
    rel.funcionariosQueComeram.length > 0 ? [`*Funcionários que comeram:* ${rel.funcionariosQueComeram.join(', ')}`] : [],
    consumo('Consumo de funcionários', rel.consumoLojaMensal, 'nenhum'),
    consumo('Consumo dos motoboys', rel.consumoLojaMotoboys, 'nenhum'),
    consumo('Cortesia a clientes', rel.cortesiaClientes, 'nenhuma'),
    dia.sangrias.length + vales.length === 0
      ? ['*Sangrias e vales:* nenhuma']
      : [
          `*Sangrias e vales: ${formatarMoeda(dia.totalSangrias)}*`,
          ...dia.sangrias.map((s) => linha(tipoDaSangria(s) === 'pagamento' ? 'Pagamento' : 'Compra', s.motivo || 'sem motivo', s.valor)),
          ...vales.map((v) => linha('Vale', [v.funcionario, v.observacao?.trim()].filter(Boolean).join(', '), v.valor)),
        ],
    dia.pix.length > 0
      ? [
          `*Compras no PIX do patrão: ${formatarMoeda(dia.totalPix)}*`,
          'Não saíram do caixa.',
          ...dia.pix.map((s) => `- ${s.motivo || 'Sem motivo'}: ${formatarMoeda(s.valor)}`),
        ]
      : [],
    estoque(rel.estoqueQuente.itens, produtosEstoque),
  ])
}

/** "- Neto: X-Burger (R$ 20,00)". */
const linha = (quem: string, oque: string, valor: number) => `- ${quem}: ${oque ? `${oque} (${formatarMoeda(valor)})` : formatarMoeda(valor)}`

function consumo(titulo: string, itens: ConsumoItem[], nada: string): string[] {
  if (itens.length === 0) return [`*${titulo}:* ${nada}`]
  return [`*${titulo}: ${formatarMoeda(somarValores(itens.map((c) => c.valor)))}*`, ...itens.map((c) => linha(c.pessoa || 'Sem nome', c.item, c.valor))]
}

function estoque(itens: EstoqueItem[], produtos: string[] | null): string[] {
  const linhas = montarLinhasEstoque(itens, produtos ?? itens.map((i) => i.produto))
  const contados = linhas.filter((l) => l.quantidade !== null)
  if (contados.length === 0) return ['*Estoque de bebidas:* não foi contado']
  const faltou = produtos ? linhas.filter((l) => l.quantidade === null).map((l) => l.produto) : []
  return [
    '*Estoque de bebidas*',
    ...contados.map((l) => `- ${l.produto}: ${l.quantidade || '0 (acabou)'}`),
    ...(faltou.length > 0 ? [`Não contado: ${faltou.join(', ')}`] : []),
  ]
}

/** Uma linha em branco entre as partes. As de uma linha só ("Cortesia a clientes: nenhuma") ficam juntas. */
function juntar(partes: string[][]): string {
  return partes
    .filter((p) => p.length > 0)
    .map((p, i, todas) => (i === 0 ? '' : p.length === 1 && todas[i - 1].length === 1 ? '\n' : '\n\n') + p.join('\n'))
    .join('')
}
