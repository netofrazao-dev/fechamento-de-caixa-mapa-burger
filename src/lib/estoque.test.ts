import { describe, expect, it } from 'vitest'
import { comQuantidade, montarLinhasEstoque, progressoEstoque, proximoSemContar, resumoProgresso } from './estoque'

const ATIVOS = ['Coca KS', 'Sprite 350ml', 'Monster Azul', 'Água S/G 330ml']

describe('estoque quente', () => {
  it('sem nada salvo: todos os produtos ativos, na ordem do cadastro, ainda sem contar', () => {
    expect(montarLinhasEstoque([], ['Coca KS', 'Pepsi Lata'])).toEqual([
      { produto: 'Coca KS', quantidade: null, desativado: false },
      { produto: 'Pepsi Lata', quantidade: null, desativado: false },
    ])
  })

  it('usa a quantidade salva mesmo com o nome escrito diferente; produto desativado só aparece se tiver quantidade', () => {
    const salvos = [
      { produto: 'coca ks', quantidade: 12 },
      { produto: 'Fanta Uva 350ml', quantidade: 3 }, // desativada depois
      { produto: 'Guaraná 1L', quantidade: 0 }, // desativado e sem contagem
    ]
    expect(montarLinhasEstoque(salvos, ['Coca KS', 'Pepsi Lata'])).toEqual([
      { produto: 'Coca KS', quantidade: 12, desativado: false },
      { produto: 'Pepsi Lata', quantidade: null, desativado: false },
      { produto: 'Fanta Uva 350ml', quantidade: 3, desativado: true },
    ])
  })

  it('zero contado é diferente de não contado (relatório antigo com 0 continua sem contar)', () => {
    const linhas = montarLinhasEstoque([{ produto: 'Coca KS', quantidade: 0, contado: true }, { produto: 'Sprite 350ml', quantidade: 0 }], ATIVOS)
    expect(linhas.map((l) => l.quantidade)).toEqual([0, null, null, null])
  })

  it('guarda só o que foi contado, na ordem do cadastro', () => {
    let itens = comQuantidade(montarLinhasEstoque([], ATIVOS), 'Monster Azul', 3).itens
    itens = comQuantidade(montarLinhasEstoque(itens, ATIVOS), 'Coca KS', 0).itens
    expect(itens).toEqual([
      { produto: 'Coca KS', quantidade: 0, contado: true },
      { produto: 'Monster Azul', quantidade: 3 },
    ])
    // Apagou o número: volta a ficar sem contar.
    itens = comQuantidade(montarLinhasEstoque(itens, ATIVOS), 'Coca KS', null).itens
    expect(itens).toEqual([{ produto: 'Monster Azul', quantidade: 3 }])
    // Desativado que foi zerado sai do relatório.
    expect(comQuantidade(montarLinhasEstoque([{ produto: 'Tubaína', quantidade: 2 }], ATIVOS), 'Tubaína', 0).itens).toEqual([])
  })

  it('progresso: quantos já foram contados, quantas unidades e quais faltam', () => {
    const linhas = montarLinhasEstoque(
      [
        { produto: 'Coca KS', quantidade: 41 },
        { produto: 'Monster Azul', quantidade: 0, contado: true },
        { produto: 'Tubaína', quantidade: 2 }, // desativada: entra nas unidades, não na lista a contar
      ],
      ATIVOS,
    )
    expect(progressoEstoque(linhas)).toEqual({ contados: 2, total: 4, unidades: 43, faltam: ['Sprite 350ml', 'Água S/G 330ml'] })
    expect(resumoProgresso({ contados: 0, total: 4, unidades: 0, faltam: ATIVOS })).toBe('Nada contado')
    expect(resumoProgresso(progressoEstoque(linhas))).toBe('2 de 4 contados')
    expect(resumoProgresso({ contados: 4, total: 4, unidades: 1, faltam: [] })).toBe('Tudo contado · 1 unidade')
    expect(resumoProgresso({ contados: 4, total: 4, unidades: 212, faltam: [] })).toBe('Tudo contado · 212 unidades')
  })

  it('próximo: pula o que já foi contado e dá a volta na lista', () => {
    const linhas = montarLinhasEstoque([{ produto: 'Sprite 350ml', quantidade: 5 }], ATIVOS)
    expect(proximoSemContar(linhas, 'Coca KS')).toBe('Monster Azul')
    expect(proximoSemContar(linhas, 'Água S/G 330ml')).toBe('Coca KS')
    expect(proximoSemContar(linhas, null)).toBe('Coca KS')
    const quase = montarLinhasEstoque(ATIVOS.slice(1).map((produto) => ({ produto, quantidade: 1 })), ATIVOS)
    expect(proximoSemContar(quase, 'Coca KS')).toBeNull()
    expect(proximoSemContar(quase, 'Sprite 350ml')).toBe('Coca KS')
  })
})
