import { describe, expect, it } from 'vitest'
import { assinaturaVales, lerEnvio, maisRecente, situacaoDoEnvio, type EnvioNoite } from './envioNoite'

const DIA = '2026-11-03'
const envio = (m: Partial<EnvioNoite> = {}): EnvioNoite => ({
  dia: DIA,
  em: '2026-11-04T03:45:00.000Z',
  como: 'compartilhado',
  por: 'Brenner',
  fechamento: 'f1',
  relatorio: 'r1',
  vales: 'v1:2000',
  ...m,
})
const agora = (m = {}) => ({ fechamento: 'f1', relatorio: 'r1', vales: 'v1:2000', pendente: false, ...m })

describe('noite enviada', () => {
  it('enviada enquanto nada muda', () => {
    expect(situacaoDoEnvio(null, agora())).toBe('falta')
    expect(situacaoDoEnvio(envio(), agora())).toBe('enviado')
  })
  it('qualquer mudança depois pede para enviar de novo', () => {
    expect(situacaoDoEnvio(envio(), agora({ fechamento: 'f2' }))).toBe('mudou')
    expect(situacaoDoEnvio(envio(), agora({ relatorio: 'r2' }))).toBe('mudou')
    expect(situacaoDoEnvio(envio(), agora({ pendente: true }))).toBe('mudou')
    // vale lançado depois do envio (não muda o relatório salvo)
    expect(situacaoDoEnvio(envio(), agora({ vales: 'v1:2000 v2:1000' }))).toBe('mudou')
  })
  it('sem os vales para comparar (tela inicial), vale o resto', () => {
    expect(situacaoDoEnvio(envio(), agora({ vales: null }))).toBe('enviado')
    expect(situacaoDoEnvio(envio({ vales: null }), agora())).toBe('enviado')
  })
  it('noite enviada só com o relatório', () => {
    expect(situacaoDoEnvio(envio({ fechamento: null }), agora({ fechamento: null }))).toBe('enviado')
    expect(situacaoDoEnvio(envio({ fechamento: null }), agora())).toBe('mudou')
  })
  it('a ordem dos vales não importa', () => {
    const a = { id: 'a', valor: 20 }, b = { id: 'b', valor: 10.5 }
    expect(assinaturaVales([a, b])).toBe(assinaturaVales([b, a]))
    expect(assinaturaVales([a])).not.toBe(assinaturaVales([{ ...a, valor: 25 }]))
  })
  it('lê só o que é desta noite e não quebra com dado estragado', () => {
    expect(lerEnvio(envio(), DIA)).toEqual(envio())
    expect(lerEnvio(envio(), '2026-11-04')).toBeNull()
    expect(lerEnvio({ dia: DIA, em: 'ontem' }, DIA)).toBeNull()
    expect(lerEnvio('x', DIA)).toBeNull()
    expect(lerEnvio({ dia: DIA, em: envio().em, como: '?' }, DIA)).toEqual(envio({ por: '', fechamento: null, relatorio: null, vales: null }))
  })
  it('entre o aparelho e a nuvem, vale o último', () => {
    const depois = envio({ em: '2026-11-04T03:50:00.000Z' })
    expect(maisRecente(envio(), depois)).toBe(depois)
    expect(maisRecente(depois, envio())).toBe(depois)
    expect(maisRecente(null, depois)).toBe(depois)
    expect(maisRecente(null, null)).toBeNull()
  })
})
