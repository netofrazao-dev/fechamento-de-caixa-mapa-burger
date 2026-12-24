import { describe, expect, it } from 'vitest'
import { resumoConsumo, resumoEstoque, resumoSecaoSangrias } from './resumosRelatorio'

const linha = (pessoa: string, item: string, valor: number) => ({ pessoa, item, valor })
/** O R$ vem com espaço que não quebra linha. */
const limpo = (s: string) => s.replace(/\u00a0/g, ' ')

describe('resumo de cada parte do relatório', () => {
  it('conta só as linhas com alguma coisa (as em branco não são salvas)', () => {
    expect(resumoConsumo([], 'Nenhum')).toBe('Nenhum')
    expect(resumoConsumo([linha('', ' ', 0)], 'Nenhum')).toBe('Nenhum')
    expect(limpo(resumoConsumo([linha('Zé', 'Coca', 7.5), linha('', '', 0), linha('', '', 2.5)], 'Nenhum'))).toBe('2 lançamento(s) · R$ 10,00')
  })
  it('sangrias: total, PIX e motivo faltando', () => {
    expect(resumoSecaoSangrias([], [])).toBe('Nenhuma')
    expect(limpo(resumoSecaoSangrias([{ valor: 20, motivo: '' }], []))).toBe('Sangrias R$ 20,00 · falta motivo')
  })
  it('estoque: só o que foi contado', () => {
    expect(resumoEstoque({ itens: [{ produto: 'Coca', quantidade: 0 }] }, ['Coca', 'Sprite'])).toBe('Nada contado')
    expect(resumoEstoque({ itens: [{ produto: 'Coca', quantidade: 3 }] }, ['Coca', 'Sprite'])).toBe('1 de 2 contados')
    // Enquanto a lista de produtos não chega, diz só quantos já foram.
    expect(resumoEstoque({ itens: [{ produto: 'Coca', quantidade: 0, contado: true }] }, null)).toBe('1 contado')
  })
})
