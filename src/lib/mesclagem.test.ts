import { describe, expect, it } from 'vitest'
import {
  assinaturaFoto,
  canonico,
  FECHAMENTO_VAZIO,
  completarFechamento,
  mesclarFechamento,
  mesclarLista,
  mesclarRelatorio,
  mesclarValor,
  RELATORIO_VAZIO,
  type ConteudoRelatorio,
} from './mesclagem'
import { DOC_FECHAMENTO, DOC_RELATORIO } from './documentos'

const rel = (mudar: Partial<ConteudoRelatorio> = {}): ConteudoRelatorio => ({ ...RELATORIO_VAZIO('2026-11-07'), ...mudar })
const s = (valor: number, motivo: string, tipo: 'compra' | 'pagamento' | 'pix' = 'compra') => ({ valor, motivo, tipo })
const foto = (n: number) => `data:image/jpeg;base64,${'A'.repeat(200 + n)}${n}`

describe('mesclagem entre aparelhos', () => {
  it('valor simples: fica o lado que mudou; os dois mudando diferente vira conflito e fica o meu', () => {
    expect(mesclarValor(1, 1, 2)).toEqual({ valor: 2, origem: 'deles' })
    expect(mesclarValor(1, 3, 1)).toEqual({ valor: 3, origem: 'meu' })
    expect(mesclarValor(1, 5, 5)).toEqual({ valor: 5, origem: 'ambos' })
    expect(mesclarValor(1, 3, 2)).toEqual({ valor: 3, origem: 'conflito' })
  })

  it('listas: junta o que cada lado acrescentou e tira o que cada lado removeu', () => {
    const k = (x: string) => x
    expect(mesclarLista(['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'd'], k).valor).toEqual(['a', 'b', 'c', 'd'])
    expect(mesclarLista(['a', 'b'], ['b'], ['a', 'b', 'd'], k).valor).toEqual(['b', 'd'])
    // a mesma linha acrescentada nos dois lados (veio do rascunho compartilhado) entra uma vez só
    expect(mesclarLista([], ['a', 'b', 'c'], ['a', 'b'], k).valor).toEqual(['a', 'b', 'c'])
    // dois iguais de propósito de um lado só continuam dois
    expect(mesclarLista(['a'], ['a', 'a'], ['a'], k).valor).toEqual(['a', 'a'])
    // linha editada num lado só: troca pela versão nova
    expect(mesclarLista(['a', 'b'], ['a', 'B'], ['a', 'b'], k).valor).toEqual(['a', 'B'])
    // ordem: a deste aparelho primeiro (não mexe nas linhas que a pessoa está digitando)
    expect(mesclarLista(['a', 'b'], ['b', 'a', 'x'], ['a', 'b', 'y'], k).valor).toEqual(['b', 'a', 'x', 'y'])
  })

  it('PC lança sangrias e consumo enquanto o celular conta o estoque e tira as fotos: nada se perde', () => {
    const base = rel({ sangrias: [s(12.5, 'pão')] })
    const pc = rel({
      sangrias: [s(12.5, 'pão'), s(30, 'gás', 'pagamento')],
      consumoLojaMensal: [{ pessoa: 'Pâmela', item: 'Coca lata', valor: 6 }],
      funcionariosQueComeram: ['Neto'],
    })
    const celular = rel({
      sangrias: [s(12.5, 'pão')],
      estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 12 }, { produto: 'Sprite 350ml', quantidade: 4 }] },
      imagem1: foto(1),
    })
    const { resultado, deFora, conflitos } = mesclarRelatorio(base, pc, celular)
    expect(resultado.sangrias).toEqual([s(12.5, 'pão'), s(30, 'gás', 'pagamento')])
    expect(resultado.consumoLojaMensal).toHaveLength(1)
    expect(resultado.funcionariosQueComeram).toEqual(['Neto'])
    expect(resultado.estoqueQuente.itens).toEqual([
      { produto: 'Coca KS', quantidade: 12 },
      { produto: 'Sprite 350ml', quantidade: 4 },
    ])
    expect(resultado.imagem1).toBe(foto(1))
    expect(deFora).toEqual(['Estoque', 'Print 1'])
    expect(conflitos).toEqual([])
  })

  it('estoque: "não tem" (zero contado) no celular chega no PC, e apagar a contagem também', () => {
    const base = rel({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 10 }] } })
    const deles = rel({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 10 }, { produto: 'Monster Azul', quantidade: 0, contado: true }] } })
    const chegou = mesclarRelatorio(base, base, deles)
    expect(chegou.resultado.estoqueQuente.itens).toEqual(deles.estoqueQuente.itens)
    expect(chegou.deFora).toEqual(['Estoque'])
    const apagado = mesclarRelatorio(deles, deles, base)
    expect(apagado.resultado.estoqueQuente.itens).toContainEqual({ produto: 'Monster Azul', quantidade: 0 })
    expect(DOC_RELATORIO.normalizar(apagado.resultado).estoqueQuente.itens).toEqual([{ produto: 'Coca KS', quantidade: 10 }])
  })

  it('estoque produto por produto; foto comparada pela assinatura (referência da nuvem vale como a mesma foto)', () => {
    const base = rel({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 10 }] }, imagem1: assinaturaFoto(foto(1)) })
    const meu = rel({
      estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 10 }, { produto: 'Monster Azul', quantidade: 3 }] },
      imagem1: foto(1),
    })
    const deles = rel({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 8 }] }, imagem1: assinaturaFoto(foto(1)), imagem2: assinaturaFoto(foto(2)) })
    const { resultado, deFora } = mesclarRelatorio(base, meu, deles)
    expect(resultado.estoqueQuente.itens).toEqual([
      { produto: 'Coca KS', quantidade: 8 },
      { produto: 'Monster Azul', quantidade: 3 },
    ])
    expect(resultado.imagem1).toBe(foto(1)) // a mesma foto: fica a daqui (já baixada)
    expect(resultado.imagem2).toBe(assinaturaFoto(foto(2))) // foto nova do outro aparelho: referência para baixar
    expect(deFora).toEqual(['Estoque', 'Print 2'])
  })

  it('mesma coisa mudada nos dois aparelhos de jeitos diferentes: fica a deste e avisa', () => {
    const base = rel({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 10 }] } })
    const meu = rel({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 9 }] }, imagem1: foto(1) })
    const deles = rel({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 7 }] }, imagem1: foto(2) })
    const { resultado, conflitos } = mesclarRelatorio(base, meu, deles)
    expect(resultado.estoqueQuente.itens[0].quantidade).toBe(9)
    expect(resultado.imagem1).toBe(foto(1))
    expect(conflitos).toEqual(['Estoque (Coca KS)', 'Print 1'])
  })

  it('consumo corrigido no Acerto (id do funcionário) não é desfeito por quem não mexeu nele', () => {
    const linha = { pessoa: 'Pamelinha', item: 'Água', valor: 3 }
    const base = rel({ consumoLojaMensal: [linha] })
    const meu = rel({ consumoLojaMensal: [linha], estragou: ['2 pães'] })
    const deles = rel({ consumoLojaMensal: [{ ...linha, pessoa: 'Pâmela', funcionarioId: 'f1' }] })
    const { resultado } = mesclarRelatorio(base, meu, deles)
    expect(resultado.consumoLojaMensal).toEqual([{ ...linha, pessoa: 'Pâmela', funcionarioId: 'f1' }])
    expect(resultado.estragou).toEqual(['2 pães'])
  })

  it('espaço sobrando digitado não conta como linha diferente', () => {
    const base = rel({ sangrias: [s(10, 'pão')] })
    const meu = rel({ sangrias: [s(10, 'pão ')] })
    const deles = rel({ sangrias: [s(10, 'pão'), s(5, 'gelo')] })
    expect(mesclarRelatorio(base, meu, deles).resultado.sangrias.map((x) => x.motivo)).toEqual(['pão ', 'gelo'])
  })

  it('fechamento: LC no PC e marmitas no celular; marmitas contadas nos dois lados somam', () => {
    const base = FECHAMENTO_VAZIO('2026-11-07')
    const pc = { ...base, lc: { ...base.lc, pix: 392, dinheiroFechamento: 135 }, marmitas: [{ prato: 'Estrogonofe', quantidade: 2 }], totalLCSistema: 700 }
    const celular = {
      ...base,
      marmitas: [
        { prato: 'Estrogonofe', quantidade: 3 },
        { prato: 'Frango Grelhado', quantidade: 6 },
      ],
      brendi: { ...base.brendi, pix: 348.24 },
    }
    const { resultado, deFora, conflitos } = mesclarFechamento(base, pc, celular)
    expect(resultado.lc.pix).toBe(392)
    expect(resultado.lc.dinheiroFechamento).toBe(135)
    expect(resultado.brendi.pix).toBe(348.24)
    expect(resultado.totalLCSistema).toBe(700)
    expect(resultado.marmitas).toEqual([
      { prato: 'Estrogonofe', quantidade: 5 },
      { prato: 'Frango Grelhado', quantidade: 6 },
    ])
    expect(deFora).toEqual(['Valores do Brendi', 'Marmitas'])
    expect(conflitos).toEqual([])
  })

  it('fechamento: o mesmo campo com valores diferentes nos dois aparelhos avisa o campo', () => {
    const base = FECHAMENTO_VAZIO('2026-11-07')
    const { resultado, conflitos } = mesclarFechamento(
      base,
      { ...base, lc: { ...base.lc, pix: 100 } },
      { ...base, lc: { ...base.lc, pix: 90 } },
    )
    expect(resultado.lc.pix).toBe(100)
    expect(conflitos).toEqual(['PIX (LC)'])
  })

  it('assinatura da foto: igual para a mesma foto, diferente para outra, e a referência é ela mesma', () => {
    expect(assinaturaFoto(foto(1))).toBe(assinaturaFoto(String(foto(1))))
    expect(assinaturaFoto(foto(1))).not.toBe(assinaturaFoto(foto(2)))
    expect(assinaturaFoto(assinaturaFoto(foto(1)))).toBe(assinaturaFoto(foto(1)))
    expect(assinaturaFoto(null)).toBeNull()
  })

  it('canônico não depende da ordem das chaves', () => {
    expect(canonico({ a: 1, b: [{ y: 2, x: 1 }] })).toBe(canonico({ b: [{ x: 1, y: 2 }], a: 1 }))
  })

  it('relatório: marmitas contadas no PC e no celular ao mesmo tempo somam', () => {
    const base = rel({ marmitas: [{ prato: 'Estrogonofe', quantidade: 2 }] })
    const pc = rel({ marmitas: [{ prato: 'Estrogonofe', quantidade: 4 }] })
    const celular = rel({ marmitas: [{ prato: 'Estrogonofe', quantidade: 3 }, { prato: 'Frango Grelhado', quantidade: 1 }] })
    const { resultado, deFora } = mesclarRelatorio(base, pc, celular)
    expect(resultado.marmitas).toEqual([
      { prato: 'Estrogonofe', quantidade: 5 },
      { prato: 'Frango Grelhado', quantidade: 1 },
    ])
    expect(deFora).toContain('Marmitas')
  })

  it('fechamento: suprimento e a observação dele vêm do aparelho que mexeu', () => {
    const base = FECHAMENTO_VAZIO('2026-11-07')
    const { resultado, deFora } = mesclarFechamento(base, { ...base, lc: { ...base.lc, pix: 10 } }, { ...base, suprimento: 50, suprimentoObs: 'troco do patrão' })
    expect(resultado).toMatchObject({ suprimento: 50, suprimentoObs: 'troco do patrão', lc: { pix: 10 } })
    expect(deFora).toEqual(['Suprimento', 'Observação do suprimento'])
  })

  it('fechamento: observação do Brendi escrita no celular chega no PC (e o PC continua com os valores dele)', () => {
    const base = FECHAMENTO_VAZIO('2026-11-07')
    const { resultado, deFora } = mesclarFechamento(base, { ...base, lc: { ...base.lc, pix: 10 } }, { ...base, brendiObs: 'comanda 1234 paga no balcão' })
    expect(resultado).toMatchObject({ brendiObs: 'comanda 1234 paga no balcão', lc: { pix: 10 } })
    expect(deFora).toEqual(['Observação do Brendi'])
  })

  it('quem fechou: o nome escolhido num aparelho chega no outro; nomes diferentes nos dois avisam', () => {
    const base = FECHAMENTO_VAZIO('2026-11-07')
    const chegou = mesclarFechamento(base, { ...base, lc: { ...base.lc, pix: 10 } }, { ...base, responsavel: 'Brenner' })
    expect(chegou.resultado).toMatchObject({ responsavel: 'Brenner', lc: { pix: 10 } })
    expect(chegou.deFora).toEqual(['Quem fechou o caixa'])
    const dois = mesclarFechamento(base, { ...base, responsavel: 'Neto' }, { ...base, responsavel: 'Brenner' })
    expect(dois.resultado.responsavel).toBe('Neto')
    expect(dois.conflitos).toEqual(['Quem fechou o caixa'])
    expect(mesclarRelatorio(rel(), rel(), rel({ responsavel: 'Diogo' }))).toMatchObject({ resultado: { responsavel: 'Diogo' }, deFora: ['Quem fez o relatório'] })
  })

  it('prints do fechamento: o tirado no celular chega no PC; trocado nos dois avisa com o nome do print', () => {
    const base = FECHAMENTO_VAZIO('2026-11-07')
    const chegou = mesclarFechamento(base, { ...base, imagem1: foto(1) }, { ...base, imagem2: assinaturaFoto(foto(2)) })
    expect(chegou.resultado).toMatchObject({ imagem1: foto(1), imagem2: assinaturaFoto(foto(2)) })
    expect(chegou.deFora).toEqual(['Print resumo Brendi'])
    const dois = mesclarFechamento(base, { ...base, imagem1: foto(1) }, { ...base, imagem1: foto(2) })
    expect(dois.resultado.imagem1).toBe(foto(1))
    expect(dois.conflitos).toEqual(['Print monitor LC'])
    // Rascunho de antes dos prints, e a limpeza antes de gravar.
    expect(completarFechamento({ observacoes: 'x' }, '2026-11-07')).toMatchObject({ imagem1: null, imagem2: null })
    expect(DOC_FECHAMENTO.normalizar({ ...base, imagem1: foto(1) })).toMatchObject({ imagem1: foto(1), imagem2: null })
  })

  it('rascunho de um aparelho ainda na versão anterior: o total de vendas, que saiu do fechamento, é ignorado', () => {
    const antigo = { ...FECHAMENTO_VAZIO('2026-11-07'), totalLCSistema: 500, totalVendasLC: 450 }
    expect(completarFechamento(antigo)).toEqual({ ...FECHAMENTO_VAZIO('2026-11-07'), totalLCSistema: 500 })
  })

  it('rascunho e registro salvo da mesma contagem (idempotente): fica a maior, sem somar duas vezes', () => {
    const vazio = rel()
    const rascunho = rel({ marmitas: [{ prato: 'Estrogonofe', quantidade: 5 }] })
    const salvo = rel({ marmitas: [{ prato: 'Estrogonofe', quantidade: 6 }] })
    expect(mesclarRelatorio(vazio, rascunho, salvo, { idempotente: true }).resultado.marmitas).toEqual([{ prato: 'Estrogonofe', quantidade: 6 }])
    expect(mesclarRelatorio(vazio, rascunho, salvo).resultado.marmitas).toEqual([{ prato: 'Estrogonofe', quantidade: 11 }])
  })
})
