import type { Fechamento, RelatorioDiario, StatusFechamento, Vale } from '../types/fechamento'
import { agregarVendasPorPrato, comMarmitasDoRelatorio, formatarMoeda } from './calculations'
import { variacao, type MetricasMes, type Variacao } from './comparacao'
import { datasEntre, diaAnterior } from './datas'
import { listarFechamentos } from './fechamentoService'
import { listarDiasLojaFechada, semDiasFechados, type DiaLojaFechada } from './lojaFechadaService'
import { resumoPorPessoa, statusPorDiferenca, vendasDoPeriodo } from './relatorioResumo'
import { listarRelatorios } from './relatorioService'
import { retiradasDoPeriodo } from './sangrias'
import { plural } from './texto'
import { listarValesDoPeriodo } from './valeService'
import { somarValores } from './vales'

/** O que o resumo do mês e o da semana têm em comum: busca, soma por dia e comparação com o período anterior. */

export interface Periodo {
  inicio: string // YYYY-MM-DD
  fim: string
}

export interface DadosDoPeriodo {
  fechamentos: Fechamento[]
  /** Fechamentos do período anterior, para comparar. */
  anterior: Fechamento[]
  relatorios: RelatorioDiario[]
  /** null = não consegui buscar os vales. */
  totalVales: number | null
  fechados: DiaLojaFechada[]
}

/** `automatica`: se qualquer parte falhar, falha tudo (a tela não troca o que já mostrava por listas vazias). */
export async function buscarPeriodo(atual: Periodo, antes: Periodo, automatica: boolean): Promise<DadosDoPeriodo> {
  const extra = <T>(p: Promise<T>, padrao: T): Promise<T> => (automatica ? p : p.catch(() => padrao))
  const de = (p: Periodo) => ({ dataInicio: p.inicio, dataFim: p.fim })
  const [fechamentos, anterior, relatorios, relatoriosAntes, vales, fechados] = await Promise.all([
    listarFechamentos(de(atual)),
    extra(listarFechamentos(de(antes)), []),
    listarRelatorios(de(atual)),
    extra(listarRelatorios(de(antes)), []),
    extra<Vale[] | null>(listarValesDoPeriodo(atual.inicio, atual.fim), null),
    extra(listarDiasLojaFechada(atual.inicio, atual.fim), []),
  ])
  return {
    // Marmitas contam pelo relatório do dia (dias antigos: pelo fechamento).
    fechamentos: comMarmitasDoRelatorio(fechamentos, relatorios),
    anterior: comMarmitasDoRelatorio(anterior, relatoriosAntes),
    relatorios,
    totalVales: vales && somarValores(vales.map((v) => v.valor)),
    fechados,
  }
}

export interface DiaDoPeriodo {
  data: string
  manha?: Fechamento
  noite?: Fechamento
  totalCaixaDia: number
  totalSistemaDia: number
  diferencaFinalDia: number
}

export function resumirPeriodo(d: DadosDoPeriodo, { inicio, fim }: Periodo, hoje: string) {
  const porDia = new Map<string, Fechamento[]>()
  for (const f of d.fechamentos) porDia.set(f.data, [...(porDia.get(f.data) ?? []), f])
  const linhas = [...porDia]
    .map(
      ([data, fs]): DiaDoPeriodo => ({
        data,
        manha: fs.find((f) => f.turno === 'manha'),
        noite: fs.find((f) => f.turno === 'noite'),
        totalCaixaDia: somarValores(fs.map((f) => f.resultado.totalCaixa)),
        totalSistemaDia: somarValores(fs.map((f) => f.resultado.totalSistema)),
        diferencaFinalDia: somarValores(fs.map((f) => f.resultado.diferencaFinal)),
      }),
    )
    .sort((a, b) => a.data.localeCompare(b.data))

  const caixa = somarValores(linhas.map((l) => l.totalCaixaDia))
  const contagem: Record<StatusFechamento, number> = { fechou: 0, sobrou: 0, faltou: 0 }
  for (const l of linhas) contagem[statusPorDiferenca(l.diferencaFinalDia)]++
  // Cobra até ontem: a noite de hoje ainda pode ser feita.
  const ontem = diaAnterior(hoje)
  const limite = fim < ontem ? fim : ontem
  const vendasPorPrato = agregarVendasPorPrato(d.fechamentos)
  return {
    linhas,
    caixa,
    sistema: somarValores(linhas.map((l) => l.totalSistemaDia)),
    diferenca: somarValores(linhas.map((l) => l.diferencaFinalDia)),
    mediaDia: linhas.length ? Math.round((caixa / linhas.length) * 100) / 100 : 0,
    contagem,
    vendas: vendasDoPeriodo(d.fechamentos),
    semFechamento: semDiasFechados(inicio <= limite ? datasEntre(inicio, limite).filter((x) => !porDia.has(x)) : [], d.fechados),
    porPessoa: resumoPorPessoa(d.fechamentos),
    retiradas: retiradasDoPeriodo(d),
    vendasPorPrato,
    marmitas: vendasPorPrato.reduce((a, [, q]) => a + q, 0),
    /** Um item por dia do período, para os gráficos (vendas null = passou e ficou sem fechamento). */
    dias: datasEntre(inicio, fim).map((data) => {
      const l = linhas.find((x) => x.data === data)
      if (!l) return { data, vendas: data < hoje ? null : 0 }
      return { data, vendas: l.totalCaixaDia, diferenca: l.diferencaFinalDia, status: statusPorDiferenca(l.diferencaFinalDia) }
    }),
  }
}

export type ResumoDoPeriodo = ReturnType<typeof resumirPeriodo>

/** "Em 20 dias, o caixa fechou certinho em 13, sobrou em 4 e faltou em 3." (só o que aconteceu) */
export function fraseDosResultados({ fechou, sobrou, faltou }: Record<StatusFechamento, number>): string {
  const total = fechou + sobrou + faltou
  const sempre = fechou === total ? 'O caixa fechou certinho' : sobrou === total ? 'Sobrou dinheiro no caixa' : faltou === total ? 'Faltou dinheiro no caixa' : null
  if (sempre) return total === 1 ? `${sempre}.` : `${sempre} nos ${total} dias.`
  const partes = [fechou && `fechou certinho em ${fechou}`, sobrou && `sobrou em ${sobrou}`, faltou && `faltou em ${faltou}`].filter(Boolean)
  return `Em ${plural(total, 'dia')}, o caixa ${partes.join(', ').replace(/, ([^,]*)$/, ' e $1')}.`
}

/**
 * Até que dia comparar com o período anterior: hoje, ou ontem enquanto a noite de hoje não foi fechada
 * (senão uma noite que ainda nem terminou faria o período parecer pior).
 */
export function ultimoDiaPronto(fechamentos: { data: string }[], hoje: string): string {
  return fechamentos.some((f) => f.data === hoje) ? hoje : diaAnterior(hoje)
}

export interface LinhaComparacao {
  nome: string
  agora: string
  antes: string
  /** null = não faz sentido em % (sobras e faltas somadas). */
  mudou: Variacao | null
  /** Neste, cair é bom (ex.: dias que faltou). */
  menorEhMelhor?: boolean
}

/** Período atual e anterior lado a lado. Marmitas só quando um dos dois teve (eram da manhã). */
export function linhasDaComparacao(atual: MetricasMes, antes: MetricasMes): LinhaComparacao[] {
  const reais = (nome: string, a: number, b: number) => ({ nome, agora: formatarMoeda(a), antes: formatarMoeda(b), mudou: variacao(a, b) })
  const conta = (nome: string, a: number, b: number) => ({ nome, agora: String(a), antes: String(b), mudou: variacao(a, b) })
  return [
    reais('Total do caixa', atual.vendas, antes.vendas),
    reais('Média por dia', atual.mediaDia, antes.mediaDia),
    { nome: 'Sobras e faltas somadas', agora: formatarMoeda(atual.diferenca), antes: formatarMoeda(antes.diferenca), mudou: null },
    { ...conta('Dias que faltou', atual.diasFaltou, antes.diasFaltou), menorEhMelhor: true },
    ...(atual.marmitas + antes.marmitas > 0 ? [conta('Marmitas vendidas', atual.marmitas, antes.marmitas)] : []),
  ]
}
