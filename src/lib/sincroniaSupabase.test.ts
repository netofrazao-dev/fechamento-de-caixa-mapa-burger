import { describe, expect, it } from 'vitest'
import { motivoDaFalha } from './sincroniaSupabase'
import { semLogin } from './supabase'

describe('respostas da nuvem', () => {
  it('erro passageiro nunca vira "não tem nada na nuvem"', () => {
    expect(motivoDaFalha({ error: null })).toBeNull()
    expect(motivoDaFalha({ error: { message: 'TypeError: Failed to fetch' } })).toBe('agora-nao')
    expect(motivoDaFalha({ error: { code: '', message: 'upstream connect error' } })).toBe('agora-nao')
    expect(motivoDaFalha({ error: { code: '57014', message: 'canceling statement due to statement timeout' } })).toBe('agora-nao')
    expect(motivoDaFalha({ error: { code: 'PGRST303', message: 'JWT expired' } })).toBe('agora-nao')
  })

  it('só sem a tabela (ou sem permissão nela) é que segue sem o rascunho compartilhado', () => {
    expect(motivoDaFalha({ error: { code: 'PGRST205' } })).toBe('sem-rascunhos')
    expect(motivoDaFalha({ error: { code: '42P01' } })).toBe('sem-rascunhos')
    expect(motivoDaFalha({ error: { code: '42501' } })).toBe('sem-rascunhos')
  })

  it('pedido ao banco com a sessão vencida (iria sem ninguém logado) é barrado; o login não', () => {
    const chave = 'chave-publica'
    expect(semLogin('https://x.supabase.co/rest/v1/rascunhos?select=dados', `Bearer ${chave}`, chave)).toBe(true)
    expect(semLogin('https://x.supabase.co/rest/v1/rascunhos?select=dados', null, chave)).toBe(true)
    expect(semLogin('https://x.supabase.co/rest/v1/rascunhos?select=dados', 'Bearer sessao-da-pessoa', chave)).toBe(false)
    expect(semLogin('https://x.supabase.co/auth/v1/token?grant_type=refresh_token', `Bearer ${chave}`, chave)).toBe(false)
  })
})
