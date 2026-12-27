import { describe, expect, it } from 'vitest'
import { formasDePagamento, notaDinheiroGaveta, resumoDoDia, resumoDoMes, resumoPorPessoa, situacaoDoCaixa } from './relatorioResumo'
import { calcularResultado } from './calculations'
import type { Fechamento, RelatorioDiario } from '../types/fechamento'

const sem = (s: string) => s.replace(/ /g, ' ')

function fechamento(): Fechamento {
  const lc = { dinheiroAbertura: 150, dinheiroFechamento: 812.5, pix: 1430.9, debito: 655.4, credito: 980, consumoLoja: 42, aPrazo: 0, ticket: 88 }
  const brendi = { pix: 310, debito: 0, credito: 120.5, creditoOnline: 245, dinheiro: 60 }
  const ajuste = { tipo: null, valor: 0 }
  return {
    id: 'f', data: '2026-11-03', turno: 'manha', createdAt: '', lc, brendi, sangrias: [], marmitas: [],
    totalLCSistema: 4020, totalVendasLC: 0, ajuste, observacoes: '', suprimento: 0, suprimentoObs: '', brendiObs: '', responsavel: '',
    resultado: calcularResultado({ lc, brendi, totalLCSistema: 4020, ajuste }),
  }
}

describe('formasDePagamento', () => {
  it('soma exatamente o Total Caixa, junta LC + Brendi e esconde zerados', () => {
    const f = fechamento()
    const itens = formasDePagamento([f])
    const soma = Math.round(itens.reduce((a, i) => a + i.valor * 100, 0)) / 100
    expect(soma).toBe(f.resultado.totalCaixa)
    expect(itens.find((i) => i.rotulo === 'PIX')?.valor).toBe(1740.9)
    expect(itens.some((i) => i.rotulo.startsWith('A prazo'))).toBe(false)
    expect(itens[0].rotulo).toBe('PIX') // maior primeiro
  })
})

describe('resumoDoDia', () => {
  const rel = (extra: Partial<RelatorioDiario> = {}) => ({ responsavel: '', marmitas: [], sangrias: [], ...extra }) as unknown as RelatorioDiario
  const antigo: Fechamento = { ...fechamento(), sangrias: [{ valor: 40, motivo: 'gás' }], marmitas: [{ prato: 'Bife', quantidade: 3 }, { prato: 'Frango', quantidade: 9 }] }

  it('sangrias: as do relatório mais os vales, com o PIX do patrão fora do total', () => {
    const sangrias: RelatorioDiario['sangrias'] = [
      { valor: 20.1, motivo: 'gelo', tipo: 'compra' },
      { valor: 80, motivo: 'pão', tipo: 'pix' },
      { valor: 70.2, motivo: 'diária', tipo: 'pagamento' },
    ]
    const dia = resumoDoDia(rel({ sangrias }), [antigo], [{ funcionario: 'Neto', valor: 50, observacao: '' }])
    expect(dia.sangrias.map((s) => s.motivo)).toEqual(['gelo', 'diária'])
    expect([dia.totalSangrias, dia.totalPix]).toEqual([140.3, 80])
  })

  it('dias antigos: as sangrias e as marmitas que ficavam no fechamento', () => {
    const dia = resumoDoDia(rel(), [antigo], [])
    expect([dia.sangrias[0].motivo, dia.totalSangrias, dia.marmitas]).toEqual(['gás', 40, 12])
    expect(dia.pratos).toEqual([['Frango', 9], ['Bife', 3]])
    expect(resumoDoDia(rel({ marmitas: [{ prato: 'Peixe', quantidade: 2 }] }), [antigo], []).marmitas).toBe(2) // contou no relatório: vale ele
  })

  it('vendas só quando o total do LC foi informado; o autor só quando foi outra pessoa', () => {
    expect(resumoDoDia(rel(), [fechamento()], []).vendas).toBeNull()
    expect(resumoDoDia(rel(), [], []).vendas).toBeNull()
    const comVendas = { ...fechamento(), totalVendasLC: 4000, responsavel: 'Diogo' }
    expect(resumoDoDia(rel({ responsavel: 'Diogo' }), [comVendas], [])).toMatchObject({ vendas: 4735.5, outroAutor: '' })
    expect(resumoDoDia(rel({ responsavel: 'Neto' }), [comVendas], []).outroAutor).toBe('Neto')
  })
})

describe('situacaoDoCaixa', () => {
  it('explica em português simples', () => {
    expect(situacaoDoCaixa(0).titulo).toBe('CAIXA FECHOU CERTINHO')
    expect(sem(situacaoDoCaixa(-31.2).titulo)).toBe('FALTOU R$ 31,20')
    expect(sem(situacaoDoCaixa(-31.2, 50).frase)).toContain('abaixo do registrado no sistema (já considerando o ajuste manual de +R$ 50,00)')
    expect(sem(situacaoDoCaixa(12.4).frase)).toContain('R$ 12,40 acima')
  })
})

describe('resumoPorPessoa', () => {
  // Fechamento com a diferença pedida (o ajuste, quando tem, já está dentro da diferença final).
  const f = (data: string, responsavel: string, diferenca: number, ajuste = 0) =>
    ({
      data,
      responsavel,
      ajuste: ajuste ? { tipo: 'adicionar', valor: ajuste } : { tipo: null, valor: 0 },
      resultado: { diferencaFinal: diferenca, status: diferenca === 0 ? 'fechou' : diferenca > 0 ? 'sobrou' : 'faltou' },
    }) as unknown as Fechamento

  it('sobra e falta de cada um somadas em separado (uma não esconde a outra)', () => {
    const r = resumoPorPessoa([f('2026-12-01', 'Brenner', 20), f('2026-12-02', 'Brenner', -20.1), f('2026-12-03', 'Brenner', -0.2), f('2026-12-04', 'Neto', 0, 15)])
    expect(r).toEqual([
      { nome: 'Brenner', fechamentos: 3, certos: 0, vezesSobrou: 1, sobrou: 20, vezesFaltou: 2, faltou: 20.3, comAjuste: 0 },
      { nome: 'Neto', fechamentos: 1, certos: 1, vezesSobrou: 0, sobrou: 0, vezesFaltou: 0, faltou: 0, comAjuste: 1 },
    ])
  })

  it('o mesmo nome escrito diferente é a mesma pessoa; sem nome fica no fim, mesmo sendo a maioria', () => {
    const r = resumoPorPessoa([
      f('2026-12-05', 'Valéria', 0), f('2026-12-01', 'valeria ', -5),
      f('2026-12-02', '', 3), f('2026-12-03', '', 0), f('2026-12-04', '', 0),
    ])
    expect(r.map((p) => [p.nome, p.fechamentos])).toEqual([['Valéria', 2], ['', 3]])
  })

  it('mês antigo, sem nenhum nome: não mostra nada', () => {
    expect(resumoPorPessoa([f('2026-10-01', '', 10), f('2026-10-02', '', 0)])).toEqual([])
    expect(resumoPorPessoa([])).toEqual([])
  })

  it('a soma bate com a diferença do mês', () => {
    const fs = [f('2026-12-01', 'Brenner', 20), f('2026-12-02', 'Neto', -7.35), f('2026-12-03', '', -1.1), f('2026-12-04', 'Neto', 0.45)]
    const total = resumoPorPessoa(fs).reduce((a, p) => a + p.sobrou - p.faltou, 0)
    expect(total).toBeCloseTo(20 - 7.35 - 1.1 + 0.45, 2)
  })
})

describe('notaDinheiroGaveta', () => {
  const f = (abertura: number, dinheiroBrendi: number, dinheiro = 500) =>
    ({ lc: { dinheiroAbertura: abertura, dinheiroFechamento: dinheiro }, brendi: { dinheiro: dinheiroBrendi } }) as unknown as Fechamento
  it('explica que é o dinheiro deixado na gaveta (com o troco de abertura e o dinheiro do Brendi)', () => {
    expect(sem(notaDinheiroGaveta([f(150, 30), f(150, 0)])!)).toBe(
      'Dinheiro em espécie que ficou no caixa no fim = o que foi deixado na gaveta para o próximo turno. Já inclui o troco de abertura (R$ 300,00) e o dinheiro recebido pelo Brendi (R$ 30,00), e já está sem o que saiu em sangrias. Não é o total de vendas.',
    )
    expect(notaDinheiroGaveta([f(0, 0)])).toContain('deixado na gaveta')
    expect(notaDinheiroGaveta([f(150, 0, 0)])).toBeNull()
  })
})

describe('resumoDoMes', () => {
  it('conta dias e resultado, saldo e maior/menor caixa — sem somar o total do caixa (tem o troco de abertura)', () => {
    const frases = resumoDoMes({
      dias: [
        { data: '2026-11-01', totalCaixaDia: 4210.5, diferencaFinalDia: 0 },
        { data: '2026-11-02', totalCaixaDia: 3890, diferencaFinalDia: 12.4 },
        { data: '2026-11-03', totalCaixaDia: 4674.3, diferencaFinalDia: -31.2 },
      ],
      diasSemFechamento: 0,
      totalMarmitas: 128,
    }).map(sem)
    expect(frases[0]).toBe('3 dias com fechamento: o caixa fechou certinho em 1, sobrou em 1 e faltou em 1.')
    expect(frases[1]).toBe('Somando o mês, faltaram R$ 18,80 no total.')
    expect(frases[2]).toBe('Maior total no caixa: 03/11 (R$ 4.674,30). Menor: 02/11 (R$ 3.890,00).')
    expect(frases[3]).toBe('Marmitas vendidas: 128 (média de 43 por dia).')
    expect(frases.join(' ')).not.toMatch(/vendas no caixa|12\.774/i)
  })
  it('mês vazio', () => {
    expect(resumoDoMes({ dias: [], diasSemFechamento: 3, totalMarmitas: 0 })).toHaveLength(1)
  })
})
