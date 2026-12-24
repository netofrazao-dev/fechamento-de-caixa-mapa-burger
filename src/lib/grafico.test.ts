import { describe, expect, it } from 'vitest'
import { datasEntre } from './datas'
import { desenhoDaColuna, marcasDoEixo, numeroCurto, rotulosDosDias } from './grafico'

describe('eixo do gráfico', () => {
  it('números curtos', () => {
    expect([350, 2500, 12000, -1000, 0].map(numeroCurto)).toEqual(['350', '2,5 mil', '12 mil', '-1 mil', '0'])
  })
  it('marcas redondas, que passam pelo zero e cobrem todos os valores', () => {
    expect(marcasDoEixo(0, 4400)).toEqual([0, 2000, 4000, 6000])
    expect(marcasDoEixo(-28, 5)).toEqual([-40, -20, 0, 20])
    for (const [menor, maior] of [[0, 1], [0, 8433.5], [-0.5, 0], [-300, 12], [120, 130]]) {
      const marcas = marcasDoEixo(menor, maior)
      expect(marcas).toContain(0)
      expect(marcas[0]).toBeLessThanOrEqual(menor)
      expect(marcas.at(-1)).toBeGreaterThanOrEqual(maior)
      expect(marcas.length).toBeLessThanOrEqual(6)
    }
  })
  it('tudo zerado ainda tem eixo', () => {
    expect(marcasDoEixo(0, 0).length).toBeGreaterThan(1)
  })
})

describe('coluna', () => {
  it('sai da linha do zero e arredonda só a ponta', () => {
    expect(desenhoDaColuna(10, 20, 100, 40)).toBe('M10,100 V44 Q10,40 14,40 H26 Q30,40 30,44 V100 Z')
    expect(desenhoDaColuna(10, 20, 100, 160)).toBe('M10,100 V156 Q10,160 14,160 H26 Q30,160 30,156 V100 Z')
  })
  it('valor bem pequeno ainda aparece', () => {
    expect(desenhoDaColuna(0, 10, 100, 99.9)).toContain('Q0,98')
  })
})

describe('dias embaixo das colunas', () => {
  const mes = datasEntre('2026-12-01', '2026-12-31')
  it('uma semana: dia da semana e número', () => {
    expect(rotulosDosDias(datasEntre('2026-12-16', '2026-12-18'), 40)).toEqual(['qua 16', 'qui 17', 'sex 18'])
  })
  it('um mês: 1, 5, 10..., e todos os dias quando cabe', () => {
    expect(rotulosDosDias(mes, 9).filter(Boolean)).toEqual(['1', '5', '10', '15', '20', '25', '30'])
    expect(rotulosDosDias(mes, 20).filter(Boolean)).toHaveLength(31)
  })
  it('vários meses: só o começo de cada um', () => {
    expect(rotulosDosDias(datasEntre('2026-10-15', '2026-12-31'), 3).filter(Boolean)).toEqual(['1/11', '1/12'])
  })
})
