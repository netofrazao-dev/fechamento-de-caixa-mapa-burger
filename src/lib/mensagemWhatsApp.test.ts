import { describe, expect, it } from 'vitest'
import type { Ajuste, Fechamento, RelatorioDiario } from '../types/fechamento'
import { calcularResultado } from './calculations'
import { mensagemDoDia } from './mensagemWhatsApp'

const SEM_AJUSTE: Ajuste = { tipo: null, valor: 0 }

function fechamento(extra: Partial<Fechamento> = {}): Fechamento {
  const lc = { dinheiroAbertura: 200, dinheiroFechamento: 450, pix: 1000, debito: 550, credito: 700, consumoLoja: 0, aPrazo: 0, ticket: 0 }
  const brendi = { pix: 200, debito: 0, credito: 200, creditoOnline: 100, dinheiro: 60 }
  const f = {
    id: 'f', data: '2026-12-26', turno: 'noite' as const, createdAt: '', lc, brendi, sangrias: [], marmitas: [],
    totalLCSistema: 2640, totalVendasLC: 3000, ajuste: SEM_AJUSTE, observacoes: '', suprimento: 0, suprimentoObs: '', brendiObs: '', responsavel: 'Neto', ...extra,
  }
  return { ...f, resultado: calcularResultado(f) }
}

function relatorio(extra: Partial<RelatorioDiario> = {}): RelatorioDiario {
  return {
    id: 'r', data: '2026-12-26', turno: 'noite', responsavel: 'Neto', aberturaCaixa: 0, fechamentoCaixa: 0, quantidadeVendida: 0, marmitas: [], estragou: [],
    funcionariosQueComeram: [], consumoLojaMensal: [], consumoLojaMotoboys: [], cortesiaClientes: [], sangrias: [], estoqueQuente: { itens: [] }, createdAt: '', updatedAt: '', ...extra,
  }
}

/** A mensagem com espaço comum no lugar do que não quebra a linha entre "R$" e o número. */
const mensagem = (p: Parameters<typeof mensagemDoDia>[0]) => mensagemDoDia(p).replace(/\u00a0/g, ' ')

describe('mensagemDoDia', () => {
  it('a noite inteira escrita: caixa, vendas, consumo, sangrias, vales, PIX e estoque', () => {
    const texto = mensagem({
      relatorio: relatorio({
        responsavel: 'Luciano',
        consumoLojaMensal: [
          { pessoa: 'Pâmela', item: 'X-Burger e Coca lata', valor: 28 },
          { pessoa: 'Brenner', item: 'Açaí', valor: 15.5 },
        ],
        cortesiaClientes: [{ pessoa: 'Dona Maria', item: 'Batata', valor: 12 }],
        sangrias: [
          { valor: 20, motivo: 'gelo', tipo: 'compra' },
          { valor: 80, motivo: 'pão', tipo: 'pix' },
          { valor: 70, motivo: 'diária do Zé', tipo: 'pagamento' },
        ],
        estoqueQuente: {
          itens: [
            { produto: 'Guaraná 1L', quantidade: 9 },
            { produto: 'Fanta 2L', quantidade: 0, contado: true },
            { produto: 'Coca KS', quantidade: 24 },
          ],
        },
      }),
      fechamentos: [fechamento({ suprimento: 100, suprimentoObs: 'troco do cofre', observacoes: 'Troco errado na mesa 4.', brendiObs: 'Comanda 1234 paga no balcão.' })],
      vales: [
        { funcionario: 'Pâmela', valor: 50, observacao: '' },
        { funcionario: 'Diogo', valor: 30, observacao: 'gasolina' },
      ],
      produtosEstoque: ['Coca KS', 'Coca lata', 'Fanta 2L', 'Guaraná 1L', 'Sprite'],
    })
    expect(texto).toBe(`*MAPA BURGER*
*Relatório da noite*
Sábado, 26/12/2026
Caixa fechado por Neto
Relatório feito por Luciano

*CAIXA FECHOU CERTINHO*
Total do caixa: R$ 3.200,00
Total do sistema: R$ 3.200,00
Observação: Troco errado na mesa 4.
Observação do Brendi: Comanda 1234 paga no balcão.

*Total de vendas: R$ 3.560,00*
LC: R$ 3.000,00
Brendi: R$ 560,00

*Dinheiro no caixa*
Abertura: R$ 200,00
Suprimento: R$ 100,00 (troco do cofre)
Fechamento: R$ 450,00

*Outras formas de pagamento*
PIX: R$ 1.200,00
Cartão de crédito: R$ 900,00
Cartão de débito: R$ 550,00
Crédito online (Brendi): R$ 100,00

*Consumo de funcionários: R$ 43,50*
- Pâmela: X-Burger e Coca lata (R$ 28,00)
- Brenner: Açaí (R$ 15,50)

*Consumo dos motoboys:* nenhum

*Cortesia a clientes: R$ 12,00*
- Dona Maria: Batata (R$ 12,00)

*Sangrias e vales: R$ 170,00*
- Compra: gelo (R$ 20,00)
- Pagamento: diária do Zé (R$ 70,00)
- Vale: Pâmela (R$ 50,00)
- Vale: Diogo, gasolina (R$ 30,00)

*Compras no PIX do patrão: R$ 80,00*
Não saíram do caixa.
- pão: R$ 80,00

*Estoque de bebidas*
- Coca KS: 24
- Fanta 2L: 0 (acabou)
- Guaraná 1L: 9
Não contado: Coca lata, Sprite`)
  })

  it('o que não teve aparece escrito, numa linha só cada, sem espaço no meio', () => {
    const texto = mensagem({ relatorio: relatorio(), fechamentos: [fechamento()] })
    expect(texto.endsWith(`

*Consumo de funcionários:* nenhum
*Consumo dos motoboys:* nenhum
*Cortesia a clientes:* nenhuma
*Sangrias e vales:* nenhuma
*Estoque de bebidas:* não foi contado`)).toBe(true)
    expect(texto).not.toMatch(/PIX do patrão|Observação|Suprimento|Marmitas|Estragou|comeram|Relatório feito por|\n\n\n/)
  })

  it('sobrou, faltou e ajuste manual', () => {
    const linhas = (f: Fechamento) => mensagem({ relatorio: relatorio(), fechamentos: [f] }).split('\n')
    expect(linhas(fechamento({ totalLCSistema: 2652.5 }))).toContain('*FALTOU R$ 12,50 NO CAIXA*')
    const comAjuste = linhas(fechamento({ totalLCSistema: 2600, ajuste: { tipo: 'remover', valor: 35 } }))
    expect(comAjuste).toContain('*SOBROU R$ 5,00 NO CAIXA*')
    expect(comAjuste).toContain('Já com o ajuste manual de -R$ 35,00')
  })

  it('sem o total do sistema preenchido, não diz que sobrou', () => {
    const f = fechamento({ totalLCSistema: 0 })
    const texto = mensagem({ relatorio: relatorio(), fechamentos: [f], faltaSistema: true })
    expect(texto).toContain('Falta o Total LC Sistema para saber se o caixa fechou.\nTotal do caixa: R$ 3.200,00\n')
    expect(texto).not.toMatch(/SOBROU|Total do sistema:/)
    // Salvo assim mesmo (a pessoa confirmou): igual ao PDF.
    expect(mensagem({ relatorio: relatorio(), fechamentos: [f] })).toContain('*SOBROU R$ 2.640,00 NO CAIXA*')
  })

  it('só o relatório, sem fechamento: diz que não tem e não inventa valores', () => {
    const texto = mensagem({ relatorio: relatorio({ consumoLojaMotoboys: [{ pessoa: 'Carlos', item: '', valor: 6 }] }), fechamentos: [] })
    expect(texto).toContain('Relatório feito por Neto\n\n*SEM FECHAMENTO DE CAIXA*\nO fechamento de caixa deste dia não foi salvo no sistema.\n\n')
    expect(texto).toContain('*Consumo dos motoboys: R$ 6,00*\n- Carlos: R$ 6,00\n')
    expect(texto).not.toMatch(/Total|Abertura|FECHOU|SOBROU|FALTOU/)
  })

  it('estoque: zero dos relatórios antigos não é "acabou", e sem a lista do cadastro só sai o que foi contado', () => {
    const itens = [{ produto: 'Coca KS', quantidade: 0 }, { produto: 'Sprite', quantidade: 4 }]
    const estoque = (produtosEstoque: string[] | null) => mensagem({ relatorio: relatorio({ estoqueQuente: { itens } }), fechamentos: [], produtosEstoque }).split('*Estoque de bebidas*')[1]
    expect(estoque(null)).toBe('\n- Sprite: 4')
    expect(estoque(['Sprite', 'Coca KS'])).toBe('\n- Sprite: 4\nNão contado: Coca KS')
  })

  it('dias antigos da manhã: marmitas, estragou, quem comeu e as sangrias que ficavam no fechamento', () => {
    const f = fechamento({
      turno: 'manha', responsavel: '', totalVendasLC: 0, sangrias: [{ valor: 10, motivo: 'gás' }],
      marmitas: [{ prato: 'Bife', quantidade: 5 }, { prato: 'Frango', quantidade: 8 }],
    })
    const r = relatorio({ turno: 'manha', responsavel: '', estragou: ['2 pães'], funcionariosQueComeram: ['Neto', 'Oneide'] })
    const texto = mensagem({ relatorio: r, fechamentos: [f] })
    expect(texto.startsWith('*MAPA BURGER*\n*Relatório do dia*\nSábado, 26/12/2026\n\n*CAIXA FECHOU CERTINHO*\n')).toBe(true)
    expect(texto).toContain('*Marmitas vendidas: 13*\n- Frango: 8\n- Bife: 5\n\n*Estragou*\n- 2 pães\n\n*Funcionários que comeram:* Neto, Oneide\n*Consumo de funcionários:* nenhum\n')
    expect(texto).toContain('*Sangrias e vales: R$ 10,00*\n- Compra: gás (R$ 10,00)')
    expect(texto).not.toMatch(/Total de vendas|fechado por|feito por/)
    // Mais antigos ainda, sem fechamento: os valores que foram digitados no relatório.
    expect(mensagem({ relatorio: { ...r, aberturaCaixa: 150, fechamentoCaixa: 90, quantidadeVendida: 41 }, fechamentos: [] })).toContain(
      '*Dinheiro no caixa*\nAbertura: R$ 150,00\nFechamento: R$ 90,00\n\n*Marmitas vendidas: 41*\n\n*Estragou*',
    )
  })

  it('o que ficou sem nome ou sem motivo não some', () => {
    const texto = mensagem({
      relatorio: relatorio({ consumoLojaMensal: [{ pessoa: '', item: 'Suco', valor: 7 }], sangrias: [{ valor: 5, motivo: '', tipo: 'pix' }, { valor: 3, motivo: '' }] }),
      fechamentos: [],
    })
    expect(texto).toContain('- Sem nome: Suco (R$ 7,00)')
    expect(texto).toContain('- Compra: sem motivo (R$ 3,00)')
    expect(texto).toContain('- Sem motivo: R$ 5,00')
  })
})
