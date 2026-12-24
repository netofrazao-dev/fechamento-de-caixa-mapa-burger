import { describe, expect, it } from 'vitest'
import { FECHAMENTO_VAZIO, RELATORIO_VAZIO, type ConteudoFechamento, type ConteudoRelatorio } from './mesclagem'
import {
  abaDaRota,
  comValoresDoFechamento,
  faltaTotalSistema,
  noitesPorTerminar,
  fechamentoDoConteudo,
  fechamentoVazio,
  linkDaNoite,
  pendenciasDaNoite,
  relatorioDoConteudo,
  relatorioVazio,
  situacaoDaParte,
  valoresDesatualizados,
  type DadosDaNoite,
} from './noite'

const DIA = '2026-11-03'
const caixa = (m: Partial<ConteudoFechamento> = {}): ConteudoFechamento => ({ ...FECHAMENTO_VAZIO(DIA), ...m })
const relatorio = (m: Partial<ConteudoRelatorio> = {}): ConteudoRelatorio => ({ ...RELATORIO_VAZIO(DIA), ...m })
const FOTO = 'data:image/jpeg;base64,AAAA'

/** Fechamento completo, com o caixa batendo. */
const pronto = (m: Partial<ConteudoFechamento> = {}): ConteudoFechamento => {
  const c = caixa({ responsavel: 'Brenner', totalLCSistema: 450, totalVendasLC: 450, imagem1: FOTO, imagem2: FOTO })
  return { ...c, lc: { ...c.lc, dinheiroAbertura: 100, dinheiroFechamento: 300, pix: 150 }, ...m }
}
const comConsumo = (m: Partial<ConteudoRelatorio> = {}) =>
  relatorio({ consumoLojaMotoboys: [{ pessoa: 'Zé', item: 'Coca', valor: 5 }], ...m })

const dados = (m: Partial<DadosDaNoite> = {}): DadosDaNoite => ({
  fechamento: pronto(),
  relatorio: comConsumo(),
  fechamentoSalvo: false,
  fechamentoPendente: true,
  relatorioSalvo: false,
  relatorioPendente: true,
  qtdVales: 0,
  valePelaMetade: false,
  hoje: DIA,
  recentes: [],
  ...m,
})
const textos = (d: DadosDaNoite) => pendenciasDaNoite(d).map((i) => `${i.tipo}: ${i.texto}`)

describe('abas da noite', () => {
  it('cada aba tem o seu endereço', () => {
    expect(abaDaRota('/novo')).toBe('fechamento')
    expect(abaDaRota('/relatorios/novo')).toBe('relatorio')
    expect(abaDaRota('/enviar')).toBe('enviar')
    expect(linkDaNoite('enviar', DIA)).toBe('/enviar?data=2026-11-03')
  })

  it('situação de cada parte', () => {
    expect(situacaoDaParte({ salvo: false, pendente: false, vazio: true })).toBe('vazio')
    expect(situacaoDaParte({ salvo: false, pendente: true, vazio: false })).toBe('preenchendo')
    expect(situacaoDaParte({ salvo: true, pendente: false, vazio: false })).toBe('salvo')
    expect(situacaoDaParte({ salvo: true, pendente: true, vazio: false })).toBe('mudou')
    // acabou de abrir: só diz que falta preencher depois que a nuvem responder
    expect(situacaoDaParte({ salvo: false, pendente: false, vazio: true, buscando: true })).toBe('buscando')
    expect(situacaoDaParte({ salvo: false, pendente: true, vazio: false, buscando: true })).toBe('preenchendo')
    expect(situacaoDaParte({ salvo: true, pendente: false, vazio: false, buscando: true })).toBe('salvo')
  })

  it('só o nome não conta como preenchido; valor que veio do fechamento não conta no relatório', () => {
    expect(fechamentoVazio(caixa({ responsavel: 'Brenner' }))).toBe(true)
    expect(fechamentoVazio(pronto())).toBe(false)
    expect(relatorioVazio(relatorio({ responsavel: 'Neto', aberturaCaixa: 100, fechamentoCaixa: 300, quantidadeVendida: 2 }))).toBe(true)
    expect(relatorioVazio(comConsumo())).toBe(false)
    // vale lançado fica na tabela de vales, mas é do relatório
    expect(relatorioVazio(relatorio(), 1)).toBe(false)
  })
})

describe('valores que o relatório copia do fechamento', () => {
  it('abertura, fechamento do dinheiro e o nome', () => {
    expect(comValoresDoFechamento(relatorio(), pronto())).toMatchObject({ aberturaCaixa: 100, fechamentoCaixa: 300, responsavel: 'Brenner' })
  })
  it('quando foi outra pessoa, fica o nome dela', () => {
    expect(comValoresDoFechamento(relatorio({ responsavel: 'Valéria' }), pronto()).responsavel).toBe('Valéria')
  })
  it('sem fechamento: fica com o que tinha, mas leva o nome escolhido', () => {
    expect(comValoresDoFechamento(relatorio({ aberturaCaixa: 80 }), null, 'Diogo')).toMatchObject({ aberturaCaixa: 80, responsavel: 'Diogo' })
  })
  it('percebe que o fechamento mudou depois de salvar o relatório', () => {
    const salvo = comValoresDoFechamento(relatorio(), pronto())
    expect(valoresDesatualizados(salvo, pronto())).toBe(false)
    const outro = pronto()
    expect(valoresDesatualizados(salvo, { ...outro, lc: { ...outro.lc, dinheiroFechamento: 310 } })).toBe(true)
  })
})

describe('o que falta antes de enviar', () => {
  it('tudo certo: nada a perguntar', () => {
    expect(textos(dados())).toEqual([])
  })

  it('nada preenchido: manda começar pelo fechamento', () => {
    const itens = pendenciasDaNoite(dados({ fechamento: caixa({ responsavel: 'Neto' }), relatorio: relatorio() }))
    expect(itens).toHaveLength(1)
    expect(itens[0]).toMatchObject({ tipo: 'falta', aba: 'fechamento' })
  })

  it('sem o nome não salva; quem já foi salvo sem nome não é cobrado', () => {
    expect(textos(dados({ fechamento: pronto({ responsavel: ' ' }) }))).toEqual(['falta: Falta dizer quem está fechando o caixa.'])
    expect(textos(dados({ fechamento: pronto({ responsavel: '' }), fechamentoSalvo: true }))).toEqual([])
  })

  it('erros do fechamento e sangria sem motivo impedem salvar e dizem onde arrumar', () => {
    const itens = pendenciasDaNoite(
      dados({ fechamento: pronto({ suprimento: 50 }), relatorio: comConsumo({ sangrias: [{ valor: 20, motivo: ' ' }] }) }),
    )
    expect(itens.map((i) => [i.tipo, i.aba, i.lugar])).toEqual([
      ['falta', 'fechamento', 'suprimento'],
      ['falta', 'relatorio', 'sangrias'],
    ])
  })

  it('valores estranhos pedem confirmação, mas só enquanto não foram salvos', () => {
    const fechamento = pronto({ totalLCSistema: 0 })
    expect(textos(dados({ fechamento })).some((t) => t.startsWith('confira: O "Total LC Sistema" está zerado'))).toBe(true)
    expect(textos(dados({ fechamento, fechamentoSalvo: true, fechamentoPendente: false }))).toEqual([])
  })

  it('sem o total do sistema: pede só ele, sem falar em sobra (a diferença ainda não quer dizer nada)', () => {
    const fechamento = pronto({ totalLCSistema: 0 })
    expect(textos(dados({ fechamento }))).toHaveLength(1)
    expect(faltaTotalSistema(fechamento, 450)).toBe(true)
    expect(faltaTotalSistema(pronto(), 450)).toBe(false)
    expect(faltaTotalSistema(caixa(), 0)).toBe(false)
  })

  it('noite de outro dia pede confirmação', () => {
    expect(textos(dados({ hoje: '2026-11-04' }))).toEqual(['confira: Este fechamento é de 03/11/2026, não de hoje. Confira a data.'])
  })

  it('print faltando só importa na hora de enviar', () => {
    const itens = pendenciasDaNoite(dados({ fechamento: pronto({ imagem2: null }) }))
    expect(itens).toEqual([
      { tipo: 'confira', soNoEnvio: true, texto: 'Sem o Print resumo Brendi.', aba: 'enviar', lugar: 'prints-enviar', acao: 'Colocar' },
    ])
  })

  it('sem nenhum dos dois prints: um aviso só', () => {
    expect(textos(dados({ fechamento: pronto({ imagem1: null, imagem2: null }) }))).toEqual([
      'confira: Sem os dois prints (monitor LC e resumo Brendi).',
    ])
  })

  it('relatório antigo com os prints nele mesmo: não cobra os do fechamento', () => {
    const d = dados({ fechamento: pronto({ imagem1: null, imagem2: null }), relatorio: comConsumo({ imagem1: FOTO }) })
    expect(textos(d)).toEqual([])
  })

  it('uma parte vazia é avisada (não impede)', () => {
    expect(textos(dados({ relatorio: relatorio() }))).toEqual([
      'confira: O relatório está vazio: nenhum consumo, sangria, vale ou estoque foi lançado.',
    ])
    expect(textos(dados({ fechamento: caixa({ responsavel: 'Neto' }) }))).toEqual([
      'confira: O fechamento do caixa está vazio. Do jeito que está, só o relatório é salvo e enviado.',
    ])
    // relatório que já foi salvo vazio não é cobrado de novo
    expect(textos(dados({ relatorio: relatorio(), relatorioSalvo: true, relatorioPendente: false }))).toEqual([])
  })

  it('só o relatório, sem ninguém escolhido: falta o nome', () => {
    expect(textos(dados({ fechamento: caixa() }))[0]).toBe('falta: Falta dizer quem está fechando o caixa.')
  })

  it('vale começado e não lançado é lembrado', () => {
    const itens = pendenciasDaNoite(dados({ relatorio: relatorio(), valePelaMetade: true }))
    expect(itens).toHaveLength(1)
    expect(itens[0]).toMatchObject({ tipo: 'confira', aba: 'relatorio', lugar: 'sangrias' })
  })

  describe('estoque', () => {
    const produtosEstoque = ['Coca 1L', 'Sprite', 'Monster', 'Água', 'Fanta', 'Guaraná']
    const contados = (...nomes: string[]) => comConsumo({ estoqueQuente: { itens: nomes.map((produto) => ({ produto, quantidade: 0, contado: true })) } })

    it('nada contado: lembra de contar e leva até a contagem', () => {
      const itens = pendenciasDaNoite(dados({ produtosEstoque }))
      expect(itens).toEqual([
        { tipo: 'confira', soNoEnvio: true, texto: 'O estoque ainda não foi contado.', aba: 'relatorio', lugar: 'estoque', acao: 'Contar' },
      ])
    })
    it('contado pela metade: diz o que falta (contar zero vale como contado)', () => {
      expect(textos(dados({ produtosEstoque, relatorio: contados('Coca 1L', 'Sprite') }))).toEqual(['confira: Falta contar no estoque: Monster, Água, Fanta, Guaraná.'])
      expect(textos(dados({ produtosEstoque, relatorio: contados('Sprite') }))).toEqual(['confira: Falta contar no estoque: Coca 1L, Monster, Água e mais 2.'])
      expect(textos(dados({ produtosEstoque, relatorio: contados(...produtosEstoque) }))).toEqual([])
    })
    it('não cobra uma noite que já passou nem quando não sabe quais são os produtos', () => {
      expect(textos(dados({ produtosEstoque, hoje: '2026-11-04' })).filter((t) => t.includes('estoque'))).toEqual([])
      expect(textos(dados({ produtosEstoque: null }))).toEqual([])
    })
  })
})

describe('do que está na tela para o PDF', () => {
  it('fechamento com os totais e o suprimento sem observação solta', () => {
    const f = fechamentoDoConteudo(pronto({ suprimentoObs: 'sobrou de antes' }), 'noite', { id: 'f1', versao: 'v1' })
    expect(f).toMatchObject({ id: 'f1', turno: 'noite', data: DIA, updatedAt: 'v1', suprimentoObs: '', responsavel: 'Brenner' })
    expect(f.resultado).toMatchObject({ totalCaixa: 450, status: 'fechou' })
  })
  it('relatório sem as fotos que ainda estão chegando do outro aparelho', () => {
    const r = relatorioDoConteudo(comConsumo({ imagem1: FOTO, imagem2: 'foto:abc:123' }), 'noite', null)
    expect(r).toMatchObject({ turno: 'noite', data: DIA, imagem1: FOTO })
  })
})

describe('noites que ficaram por terminar', () => {
  const ontem = '2026-11-02'
  const salva = (data: string) => ({ data, turno: 'noite' as const })
  const rascunho = (tipo: 'fechamento' | 'relatorio', data: string, m: { edicao?: boolean; turno?: 'manha' | 'noite' } = {}) => ({
    tipo,
    data,
    turno: 'noite' as const,
    edicao: false,
    ...m,
  })
  const lista = (p: Partial<Parameters<typeof noitesPorTerminar>[0]>) =>
    noitesPorTerminar({ ontem, fechamentos: [], relatorios: [], rascunhos: [], ...p }).map((x) => `${x.texto} [${x.acao} ${x.link}]${x.semNada ? ' sem nada' : ''}`)

  it('ontem completo: nada a lembrar; ontem sem nada: pode ter sido folga', () => {
    expect(lista({ fechamentos: [salva(ontem)], relatorios: [salva(ontem)] })).toEqual([])
    expect(lista({})).toEqual(['Ontem (02/11) ficou sem fechamento. [Lançar /novo?data=2026-11-02] sem nada'])
    expect(lista({ fechamentos: [salva(ontem)] })).toEqual(['Ontem (02/11) ficou sem relatório. [Fazer o relatório /relatorios/novo?data=2026-11-02]'])
  })

  it('preencheu e foi embora sem enviar: diz isso e leva para terminar', () => {
    expect(lista({ rascunhos: [rascunho('fechamento', ontem), rascunho('relatorio', ontem)] })).toEqual([
      'Ontem (02/11): a noite foi preenchida, mas não foi salva nem enviada. [Terminar /enviar?data=2026-11-02]',
    ])
    expect(lista({ rascunhos: [rascunho('relatorio', ontem)] })).toEqual([
      'Ontem (02/11) ficou sem fechamento: só o relatório foi começado. [Terminar /novo?data=2026-11-02]',
    ])
    expect(lista({ fechamentos: [salva(ontem)], rascunhos: [rascunho('relatorio', ontem)] })).toEqual([
      'Ontem (02/11): o relatório foi preenchido, mas não foi salvo. [Terminar /enviar?data=2026-11-02]',
    ])
  })

  it('noite mais antiga preenchida e não salva também é lembrada (até duas semanas)', () => {
    const tudo = { fechamentos: [salva(ontem)], relatorios: [salva(ontem)] }
    expect(lista({ ...tudo, rascunhos: [rascunho('fechamento', '2026-10-31')] })).toEqual([
      'Sábado (31/10): a noite foi preenchida, mas não foi salva nem enviada. [Terminar /enviar?data=2026-10-31]',
    ])
    expect(lista({ ...tudo, rascunhos: [rascunho('fechamento', '2026-10-18')] })).toEqual([])
  })

  it('não conta: rascunho já salvo, correção, dia antigo da manhã e a noite de hoje', () => {
    const tudo = { fechamentos: [salva(ontem), salva('2026-10-31')], relatorios: [salva(ontem), salva('2026-10-31')] }
    const rascunhos = [
      rascunho('fechamento', '2026-10-31'),
      rascunho('fechamento', '2026-10-30', { edicao: true }),
      rascunho('relatorio', '2026-10-29', { turno: 'manha' }),
      rascunho('fechamento', '2026-11-03'),
    ]
    expect(lista({ ...tudo, rascunhos })).toEqual([])
  })
})
