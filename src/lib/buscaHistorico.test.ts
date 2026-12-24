import { describe, expect, it } from 'vitest'
import { buscarItens, itensDoDia, resultadosDaBusca } from './buscaHistorico'
import type { Fechamento, RelatorioDiario, Vale } from '../types/fechamento'

const fechamento = {
  observacoes: 'Troco convertido em PIX',
  sangrias: [],
  marmitas: [{ prato: 'Parmegiana de frango', quantidade: 3 }],
} as unknown as Fechamento
const relatorio = {
  sangrias: [
    { valor: 30, motivo: 'pagamento do gás', tipo: 'pagamento' },
    { valor: 80, motivo: 'carne no açougue', tipo: 'pix' },
  ],
  consumoLojaMensal: [{ pessoa: 'Pâmela', item: 'Coca lata', valor: 6 }],
  consumoLojaMotoboys: [],
  cortesiaClientes: [],
  estragou: ['400g de arroz'],
  funcionariosQueComeram: ['Neto'],
} as unknown as RelatorioDiario
const vales = [
  { funcionario: 'Neto', valor: 100, observacao: 'adiantamento', excluidoEm: null },
  { funcionario: 'Diogo', valor: 50, observacao: '', excluidoEm: '2026-11-03T10:00:00Z' },
] as unknown as Vale[]
const itens = itensDoDia({ fechamentos: [fechamento], relatorio, vales })

describe('busca do Histórico', () => {
  it('acha sem acento e sem diferenciar maiúscula', () => {
    expect(buscarItens(itens, 'GAS')).toEqual([{ rotulo: 'Sangria — Pagamentos', texto: 'pagamento do gás', valor: 30 }])
    expect(buscarItens(itens, 'acougue')[0].rotulo).toBe('Sangria — PIX')
  })

  it('todas as palavras precisam aparecer; o "onde" também conta', () => {
    expect(buscarItens(itens, 'vale neto')).toEqual([{ rotulo: 'Vale', texto: 'Neto — adiantamento', valor: 100 }])
    expect(buscarItens(itens, 'neto').map((i) => i.rotulo).sort()).toEqual(['Comeu na loja', 'Vale'])
  })

  it('acha consumo, estragos, observação e prato vendido; ignora vale excluído', () => {
    expect(buscarItens(itens, 'coca')[0].rotulo).toBe('Consumo de funcionário')
    expect(buscarItens(itens, 'arroz')[0].rotulo).toBe('Estragou')
    expect(buscarItens(itens, 'troco')[0].rotulo).toBe('Observação do caixa')
    expect(buscarItens(itens, 'parmegiana')[0].texto).toBe('Parmegiana de frango (3)')
    expect(buscarItens(itens, 'diogo')).toEqual([])
  })

  it('busca vazia não acha nada', () => {
    expect(buscarItens(itens, '   ')).toEqual([])
  })

  it('resultado por dia, com vales de dias sem fechamento e mais recentes primeiro', () => {
    const r = resultadosDaBusca(
      {
        fechamentos: [{ ...fechamento, data: '2026-11-01', id: 'f1' } as Fechamento],
        relatorios: [{ ...relatorio, data: '2026-11-01', id: 'r1' } as RelatorioDiario],
        vales: [{ ...vales[0], data: '2026-11-03' } as Vale, { ...vales[0], data: '2026-11-01' } as Vale],
      },
      'neto',
    )
    expect(r.map((x) => x.data)).toEqual(['2026-11-03', '2026-11-01'])
    expect(r[0].fechamento).toBeUndefined()
    expect(r[1].achados.map((a) => a.rotulo).sort()).toEqual(['Comeu na loja', 'Vale'])
  })

  it('manhã e noite do mesmo dia aparecem separadas (cada uma com o seu relatório)', () => {
    const r = resultadosDaBusca(
      {
        fechamentos: [],
        relatorios: [
          { ...relatorio, data: '2026-12-07', id: 'rm', turno: 'manha' } as RelatorioDiario,
          { ...relatorio, data: '2026-12-07', id: 'rn', turno: 'noite' } as RelatorioDiario,
        ],
        vales: [],
      },
      'neto',
    )
    expect(r.map((x) => [x.turno, x.relatorio?.id])).toEqual([
      ['manha', 'rm'],
      ['noite', 'rn'],
    ])
  })

  it('acha pelo nome de quem fechou o caixa ou fez o relatório', () => {
    const f = { ...fechamento, turno: 'noite', responsavel: 'Brenner' } as unknown as Fechamento
    const r = { ...relatorio, turno: 'noite', responsavel: 'Diogo' } as unknown as RelatorioDiario
    const lista = itensDoDia({ fechamentos: [f], relatorio: r, vales: [] })
    expect(buscarItens(lista, 'brenner')).toEqual([{ rotulo: 'Quem fechou o caixa', texto: 'Brenner' }])
    expect(buscarItens(lista, 'quem diogo')).toEqual([{ rotulo: 'Quem fez o relatório', texto: 'Diogo' }])
  })

  it('acha a observação do Brendi', () => {
    const f = { ...fechamento, brendiObs: 'Comanda 1234 fechada no Brendi, paga no balcão' } as unknown as Fechamento
    expect(buscarItens(itensDoDia({ fechamentos: [f], vales: [] }), 'comanda 1234')).toEqual([
      { rotulo: 'Observação do Brendi', texto: 'Comanda 1234 fechada no Brendi, paga no balcão' },
    ])
  })

  it('acha o suprimento pela observação e as marmitas contadas no relatório', () => {
    const f = { ...fechamento, suprimento: 50, suprimentoObs: 'troco trazido pelo patrão', marmitas: [] } as unknown as Fechamento
    const r = { ...relatorio, marmitas: [{ prato: 'Frango Grelhado', quantidade: 4 }] } as unknown as RelatorioDiario
    const lista = itensDoDia({ fechamentos: [f], relatorio: r, vales: [] })
    expect(buscarItens(lista, 'patrao')).toEqual([{ rotulo: 'Suprimento', texto: 'troco trazido pelo patrão', valor: 50 }])
    expect(buscarItens(lista, 'frango')).toEqual([{ rotulo: 'Prato vendido', texto: 'Frango Grelhado (4)' }])
  })
})
