import { describe, expect, it } from 'vitest'
import { contaDe, contaVazia, mostrarConta, teclar, temOperacao, valorDaConta, type Conta, type TeclaConta } from './contaEstoque'

const TECLAS: Record<string, TeclaConta> = { x: '*', '<': 'apagar' }
const digitar = (teclas: string, inicio: Conta = contaVazia) => [...teclas].reduce((c, t) => teclar(c, TECLAS[t] ?? (t as TeclaConta)), inicio)

describe('conta no teclado da contagem', () => {
  it('número simples, sem zero à esquerda e com limite de 4 algarismos', () => {
    expect(valorDaConta(digitar('24').texto)).toBe(24)
    expect(digitar('05').texto).toBe('5')
    expect(digitar('12345').texto).toBe('1234')
    expect(valorDaConta(digitar('0').texto)).toBe(0)
    expect(valorDaConta(digitar('').texto)).toBeNull()
  })

  it('fardos: 3 × 12 + 5 = 41 (a multiplicação vem antes)', () => {
    const c = digitar('3x12+5')
    expect(valorDaConta(c.texto)).toBe(41)
    expect(mostrarConta(c.texto)).toBe('3 × 12 + 5')
    expect(valorDaConta(digitar('5+3x12').texto)).toBe(41)
    expect(temOperacao(c.texto)).toBe(true)
    expect(temOperacao('41')).toBe(false)
  })

  it('no meio da conta vale o que já dá para calcular', () => {
    expect(valorDaConta(digitar('3x').texto)).toBe(3)
    expect(mostrarConta(digitar('3x').texto)).toBe('3 ×')
    expect(valorDaConta(digitar('3x12+').texto)).toBe(36)
    // Trocou de ideia no sinal: fica o último. Sinal sem número antes não entra.
    expect(digitar('3+x12').texto).toBe('3*12')
    expect(digitar('+5').texto).toBe('5')
  })

  it('voltando num produto já contado: digitar troca o número; "+" soma nele; apagar tira o último algarismo', () => {
    expect(digitar('7', contaDe(12)).texto).toBe('7')
    expect(valorDaConta(digitar('+6', contaDe(12)).texto)).toBe(18)
    expect(digitar('<', contaDe(12)).texto).toBe('1')
    expect(valorDaConta(digitar('<<', contaDe(12)).texto)).toBeNull()
    expect(contaDe(null)).toEqual(contaVazia)
    expect(contaDe(0).texto).toBe('0')
  })

  it('conta que passaria do limite não entra', () => {
    expect(valorDaConta(digitar('9999x9999').texto)).toBeLessThanOrEqual(99_999)
  })
})
