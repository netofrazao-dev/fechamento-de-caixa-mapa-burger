import { describe, expect, it } from 'vitest'
import type { Fechamento, Turno } from '../types/fechamento'
import { calcularResultado } from './calculations'
import { metricasDoMes } from './comparacao'
import { fraseDosResultados, linhasDaComparacao, resumirPeriodo, ultimoDiaPronto, type DadosDoPeriodo } from './resumoPeriodo'

const limpo = (s: string) => s.replace(/\u00a0/g, ' ')

/** Fechamento com `caixa` em PIX e o sistema marcando `sistema`. */
function fechamento(data: string, caixa: number, sistema = caixa, turno: Turno = 'noite'): Fechamento {
  const lc = { dinheiroAbertura: 0, dinheiroFechamento: 0, pix: caixa, debito: 0, credito: 0, consumoLoja: 0, aPrazo: 0, ticket: 0 }
  const brendi = { pix: 0, debito: 0, credito: 0, creditoOnline: 0, dinheiro: 0 }
  const ajuste = { tipo: null, valor: 0 }
  return {
    id: `${data}-${turno}`, data, turno, createdAt: '', lc, brendi, sangrias: [], marmitas: [], totalLCSistema: sistema, totalVendasLC: 0, ajuste,
    observacoes: '', suprimento: 0, suprimentoObs: '', brendiObs: '', responsavel: '', resultado: calcularResultado({ lc, brendi, totalLCSistema: sistema, ajuste }),
  }
}
const periodo = { inicio: '2026-12-01', fim: '2026-12-07' }
const dados = (m: Partial<DadosDoPeriodo> = {}): DadosDoPeriodo => ({ fechamentos: [], anterior: [], relatorios: [], totalVales: 0, fechados: [], ...m })

describe('resumo de um período', () => {
  it('soma manhã e noite do mesmo dia e conta como o caixa fechou', () => {
    const r = resumirPeriodo(
      dados({ fechamentos: [fechamento('2026-12-02', 500, 510), fechamento('2026-12-01', 200, 200, 'manha'), fechamento('2026-12-01', 300, 295)] }),
      periodo,
      '2026-12-10',
    )
    expect(r.linhas.map((l) => [l.data, l.totalCaixaDia, l.diferencaFinalDia])).toEqual([
      ['2026-12-01', 500, 5],
      ['2026-12-02', 500, -10],
    ])
    expect(r).toMatchObject({ caixa: 1000, diferenca: -5, mediaDia: 500, contagem: { fechou: 0, sobrou: 1, faltou: 1 } })
  })

  it('a noite de hoje não é cobrada como "sem fechamento", e o dia de loja fechada também não', () => {
    const fechados = [{ data: '2026-12-02', motivo: 'folga', marcadoEm: '2026-12-02T10:00:00Z', usuario: null }]
    const r = resumirPeriodo(dados({ fechamentos: [fechamento('2026-12-01', 100)], fechados }), periodo, '2026-12-04')
    expect(r.semFechamento).toEqual(['2026-12-03'])
    // No gráfico: passou sem fechar = vazio; hoje e o que ainda vem = zero.
    expect(r.dias.map((d) => d.vendas)).toEqual([100, null, null, 0, 0, 0, 0])
  })

  it('período que ainda não começou não tem nada para cobrar', () => {
    expect(resumirPeriodo(dados(), periodo, '2026-12-01').semFechamento).toEqual([])
  })
})

describe('frases e comparação', () => {
  it('diz só o que aconteceu', () => {
    expect(fraseDosResultados({ fechou: 1, sobrou: 0, faltou: 0 })).toBe('O caixa fechou certinho.')
    expect(fraseDosResultados({ fechou: 6, sobrou: 0, faltou: 0 })).toBe('O caixa fechou certinho nos 6 dias.')
    expect(fraseDosResultados({ fechou: 13, sobrou: 4, faltou: 3 })).toBe('Em 20 dias, o caixa fechou certinho em 13, sobrou em 4 e faltou em 3.')
    expect(fraseDosResultados({ fechou: 5, sobrou: 0, faltou: 1 })).toBe('Em 6 dias, o caixa fechou certinho em 5 e faltou em 1.')
    expect(fraseDosResultados({ fechou: 0, sobrou: 0, faltou: 1 })).toBe('Faltou dinheiro no caixa.')
    expect(fraseDosResultados({ fechou: 0, sobrou: 2, faltou: 0 })).toBe('Sobrou dinheiro no caixa nos 2 dias.')
  })

  it('compara até ontem enquanto a noite de hoje não foi fechada', () => {
    expect(ultimoDiaPronto([{ data: '2026-12-02' }], '2026-12-03')).toBe('2026-12-02')
    expect(ultimoDiaPronto([{ data: '2026-12-03' }], '2026-12-03')).toBe('2026-12-03')
  })

  it('sobras e faltas não viram porcentagem; marmitas só se teve', () => {
    const linhas = linhasDaComparacao(metricasDoMes([fechamento('2026-12-01', 1100, 1110)]), metricasDoMes([fechamento('2026-11-01', 1000)]))
    expect(linhas.map((l) => l.nome)).toEqual(['Total do caixa', 'Média por dia', 'Sobras e faltas somadas', 'Dias que faltou'])
    expect(limpo(`${linhas[0].agora} ${linhas[0].antes}`)).toBe('R$ 1.100,00 R$ 1.000,00')
    expect(linhas[2].mudou).toBeNull()
    expect(linhas[3]).toMatchObject({ agora: '1', antes: '0', menorEhMelhor: true })
  })
})
