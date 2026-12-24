import { describe, expect, it } from 'vitest'
import { maiuscula, plural, semAcento } from './texto'

describe('semAcento (impressão térmica)', () => {
  it('remove acentos e cedilha', () => {
    expect(semAcento('Crédito Online — não açaí Pâmela')).toBe('Credito Online  nao acai Pamela')
  })

  it('mantém texto simples e lida com vazio', () => {
    expect(semAcento('PIX 10,50')).toBe('PIX 10,50')
    expect(semAcento('')).toBe('')
  })
})

describe('palavras com número', () => {
  it('usa o singular só para 1', () => {
    expect([0, 1, 2].map((n) => plural(n, 'dia'))).toEqual(['0 dias', '1 dia', '2 dias'])
    expect(plural(3, 'sangria lançada', 'sangrias lançadas')).toBe('3 sangrias lançadas')
    expect(plural(1234, 'vale')).toBe('1.234 vales')
  })
  it('começa a frase com maiúscula', () => {
    expect(maiuscula('dezembro de 2026')).toBe('Dezembro de 2026')
    expect(maiuscula('')).toBe('')
  })
})
