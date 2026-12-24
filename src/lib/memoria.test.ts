import { describe, expect, it } from 'vitest'
import { esquecerTudo, lembrado, lembrar, mudaDados } from './memoria'

describe('o que a tela mostrou por último', () => {
  it('lembra por chave e esquece tudo de uma vez', () => {
    lembrar('vales|2026-11', [1, 2])
    expect(lembrado('vales|2026-11')).toEqual([1, 2])
    expect(lembrado('vales|2026-12')).toBeNull()
    esquecerTudo()
    expect(lembrado('vales|2026-11')).toBeNull()
  })

  it('só esquece com pedido que muda o banco (rascunho não conta)', () => {
    const banco = 'https://x.supabase.co/rest/v1'
    expect(mudaDados(`${banco}/vales?id=eq.1`, 'PATCH')).toBe(true)
    expect(mudaDados(`${banco}/rpc/fechar_mes`, 'post')).toBe(true)
    expect(mudaDados(`${banco}/vales?select=*`, 'GET')).toBe(false)
    expect(mudaDados(`${banco}/vales?select=*`, undefined)).toBe(false)
    expect(mudaDados(`${banco}/rascunhos?chave=eq.a`, 'PATCH')).toBe(false)
    expect(mudaDados('https://x.supabase.co/auth/v1/token', 'POST')).toBe(false)
  })
})
