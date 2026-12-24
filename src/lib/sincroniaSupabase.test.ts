import { describe, expect, it } from 'vitest'
import { motivoDaFalha, naoGravou } from './sincroniaSupabase'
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

  it('rascunho recusado não impede de salvar; internet, login vencido e servidor ocupado são só "tenta de novo"', () => {
    expect(naoGravou({ error: { code: '42P01' }, status: 404 })).toBe('indisponivel')
    expect(naoGravou({ error: { code: '22P05', message: 'unsupported Unicode escape sequence' }, status: 400 })).toBe('indisponivel')
    expect(naoGravou({ error: { message: 'Request Entity Too Large' }, status: 413 })).toBe('indisponivel')
    expect(naoGravou({ error: { message: 'TypeError: Failed to fetch' }, status: 0 })).toBeUndefined()
    expect(naoGravou({ error: { code: 'PGRST303', message: 'JWT expired' }, status: 401 })).toBeUndefined()
    expect(naoGravou({ error: { message: 'Too Many Requests' }, status: 429 })).toBeUndefined()
    expect(naoGravou({ error: { code: '57014' }, status: 500 })).toBeUndefined()
    expect(naoGravou({ error: { message: 'upstream connect error' }, status: 503 })).toBeUndefined()
  })

  it('pedido ao banco com a sessão vencida (iria sem ninguém logado) é barrado; o login não', () => {
    const chave = 'chave-publica'
    expect(semLogin('https://x.supabase.co/rest/v1/rascunhos?select=dados', `Bearer ${chave}`, chave)).toBe(true)
    expect(semLogin('https://x.supabase.co/rest/v1/rascunhos?select=dados', null, chave)).toBe(true)
    expect(semLogin('https://x.supabase.co/rest/v1/rascunhos?select=dados', 'Bearer sessao-da-pessoa', chave)).toBe(false)
    expect(semLogin('https://x.supabase.co/auth/v1/token?grant_type=refresh_token', `Bearer ${chave}`, chave)).toBe(false)
  })
})
