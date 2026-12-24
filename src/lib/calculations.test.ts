import { describe, expect, it } from 'vitest'
import {
  agregarVendasPorPrato,
  calcularAjusteAplicado,
  calcularResultado,
  calcularStatus,
  calcularTotalBrendi,
  calcularTotalLC,
  comMarmitasDoRelatorio,
  totalMarmitas,
  totalVendasDoDia,
  vendasDoBrendi,
} from './calculations'
import type { DadosBrendi, DadosLC } from '../types/fechamento'

// Exemplo completo do documento de regras do fechamento.
const lcExemplo: DadosLC = {
  dinheiroAbertura: 150,
  dinheiroFechamento: 500,
  pix: 800,
  debito: 300,
  credito: 400,
  consumoLoja: 50,
  aPrazo: 100,
  ticket: 50,
}
const brendiExemplo: DadosBrendi = { pix: 200, debito: 100, credito: 150, creditoOnline: 50, dinheiro: 80 }

describe('Total LC', () => {
  it('soma tudo menos dinheiro de abertura (exemplo do documento = 2200)', () => {
    expect(calcularTotalLC(lcExemplo)).toBe(2200)
  })

  it('dinheiro de abertura não altera o total', () => {
    expect(calcularTotalLC({ ...lcExemplo, dinheiroAbertura: 9999 })).toBe(2200)
  })
})

describe('Total Brendi', () => {
  it('não inclui o dinheiro Brendi (exemplo do documento = 500)', () => {
    expect(calcularTotalBrendi(brendiExemplo)).toBe(500)
  })
})

describe('Resultado completo', () => {
  it('exemplo do documento: faltou R$ 60', () => {
    const r = calcularResultado({ lc: lcExemplo, brendi: brendiExemplo, totalLCSistema: 2180, ajuste: { tipo: null, valor: 0 } })
    expect(r.totalLC).toBe(2200)
    expect(r.totalBrendi).toBe(500)
    expect(r.totalCaixa).toBe(2700)
    expect(r.totalSistema).toBe(2760) // 2180 + 500 + 80 (dinheiro Brendi entra aqui)
    expect(r.diferencaOriginal).toBe(-60)
    expect(r.diferencaFinal).toBe(-60)
    expect(r.status).toBe('faltou')
  })

  it('ajuste de +60 faz o caixa fechar', () => {
    const r = calcularResultado({
      lc: lcExemplo,
      brendi: brendiExemplo,
      totalLCSistema: 2180,
      ajuste: { tipo: 'adicionar', valor: 60 },
    })
    expect(r.ajusteAplicado).toBe(60)
    expect(r.diferencaFinal).toBe(0)
    expect(r.status).toBe('fechou')
  })

  it("fecha quando bate exato e sobra quando o caixa é maior que o sistema", () => {
    const r = calcularResultado({ lc: lcExemplo, brendi: brendiExemplo, totalLCSistema: 2120, ajuste: { tipo: null, valor: 0 } })
    expect(r.diferencaOriginal).toBe(0) // 2120 + 500 + 80 = 2700 = total caixa
    expect(r.status).toBe('fechou')
    const sobrou = calcularResultado({ lc: lcExemplo, brendi: brendiExemplo, totalLCSistema: 2100, ajuste: { tipo: null, valor: 0 } })
    expect(sobrou.diferencaFinal).toBe(20)
    expect(sobrou.status).toBe('sobrou')
  })

  it('"remover" subtrai da diferença', () => {
    const r = calcularResultado({
      lc: lcExemplo,
      brendi: brendiExemplo,
      totalLCSistema: 2100,
      ajuste: { tipo: 'remover', valor: 20 },
    })
    expect(r.diferencaOriginal).toBe(20)
    expect(r.ajusteAplicado).toBe(-20)
    expect(r.diferencaFinal).toBe(0)
  })
})

describe('Ajuste', () => {
  it('sem tipo ou sem valor não aplica nada', () => {
    expect(calcularAjusteAplicado({ tipo: null, valor: 50 })).toBe(0)
    expect(calcularAjusteAplicado({ tipo: 'adicionar', valor: 0 })).toBe(0)
  })

  it('usa sempre o valor absoluto (sinal vem do tipo)', () => {
    expect(calcularAjusteAplicado({ tipo: 'adicionar', valor: -15 })).toBe(15)
    expect(calcularAjusteAplicado({ tipo: 'remover', valor: -15 })).toBe(-15)
  })
})

describe('Status e arredondamento', () => {
  it('diferença menor que meio centavo conta como "fechou"', () => {
    expect(calcularStatus(0.004)).toBe('fechou')
    expect(calcularStatus(-0.004)).toBe('fechou')
    expect(calcularStatus(0.01)).toBe('sobrou')
    expect(calcularStatus(-0.01)).toBe('faltou')
  })

  it('não acumula erro de ponto flutuante (0.1 + 0.2)', () => {
    const lc: DadosLC = { ...lcExemplo, dinheiroFechamento: 0.1, pix: 0.2, debito: 0, credito: 0, consumoLoja: 0, aPrazo: 0, ticket: 0 }
    expect(calcularTotalLC(lc)).toBe(0.3)
  })
})

describe('Marmitas', () => {
  it('soma a quantidade de todos os pratos', () => {
    expect(totalMarmitas([{ quantidade: 2 }, { quantidade: 1 }, { quantidade: 6 }])).toBe(9)
    expect(totalMarmitas([])).toBe(0)
  })

  it('agrega vendas por prato entre fechamentos, do mais vendido pro menos', () => {
    const resultado = agregarVendasPorPrato([
      { marmitas: [{ prato: 'Estrogonofe', quantidade: 2 }, { prato: 'Bife Acebolado', quantidade: 6 }] },
      { marmitas: [{ prato: 'Estrogonofe', quantidade: 3 }, { prato: 'Frango Grelhado', quantidade: 1 }] },
    ])
    expect(resultado).toEqual([
      ['Bife Acebolado', 6],
      ['Estrogonofe', 5],
      ['Frango Grelhado', 1],
    ])
  })
})

describe('marmitas contadas no relatório do dia', () => {
  it('o fechamento passa a usar a contagem do relatório do mesmo dia; dia antigo fica com a do fechamento', () => {
    const fechamentos = [
      { data: '2026-11-10', marmitas: [] as { prato: string; quantidade: number }[] },
      { data: '2026-10-01', marmitas: [{ prato: 'Picadinho', quantidade: 9 }] },
    ]
    const relatorios = [
      { data: '2026-11-10', marmitas: [{ prato: 'Estrogonofe', quantidade: 12 }] },
      { data: '2026-10-01', marmitas: [] },
    ]
    const r = comMarmitasDoRelatorio(fechamentos, relatorios)
    expect(r[0].marmitas).toEqual([{ prato: 'Estrogonofe', quantidade: 12 }])
    expect(r[1].marmitas).toEqual([{ prato: 'Picadinho', quantidade: 9 }])
    expect(agregarVendasPorPrato(r)).toEqual([
      ['Estrogonofe', 12],
      ['Picadinho', 9],
    ])
  })
})

describe('Total de vendas do dia', () => {
  const brendi: DadosBrendi = { pix: 100.1, debito: 50, credito: 60, creditoOnline: 30, dinheiro: 45.25 }

  it('= "Total de vendas" do LC + todos os valores do Brendi, com o dinheiro', () => {
    expect(vendasDoBrendi(brendi)).toBe(285.35)
    expect(totalVendasDoDia({ totalVendasLC: 1850.4, brendi })).toBe(2135.75)
    expect(calcularTotalBrendi(brendi)).toBe(240.1) // o Total Brendi da conta do caixa segue sem o dinheiro
  })

  it('sem o total de vendas do LC (fechamento antigo) fica sem total', () => {
    expect(totalVendasDoDia({ totalVendasLC: 0, brendi })).toBeNull()
    expect(totalVendasDoDia({ brendi })).toBeNull()
  })
})

describe('marmitas do relatório por turno', () => {
  it('o fechamento da noite não pega as marmitas do relatório da manhã (não conta duas vezes)', () => {
    const manha = { data: '2026-12-07', turno: 'manha' as const, marmitas: [] }
    const noite = { data: '2026-12-07', turno: 'noite' as const, marmitas: [] }
    const relatorios = [
      { data: '2026-12-07', turno: 'manha' as const, marmitas: [{ prato: 'Estrogonofe', quantidade: 20 }] },
      { data: '2026-12-07', turno: 'noite' as const, marmitas: [] },
    ]
    const [m, n] = comMarmitasDoRelatorio([manha, noite], relatorios)
    expect(totalMarmitas(m.marmitas)).toBe(20)
    expect(totalMarmitas(n.marmitas)).toBe(0)
    // relatório antigo (sem turno) vale para a manhã
    expect(totalMarmitas(comMarmitasDoRelatorio([manha], [{ data: '2026-12-07', marmitas: [{ prato: 'X', quantidade: 3 }] }])[0].marmitas)).toBe(3)
  })
})
