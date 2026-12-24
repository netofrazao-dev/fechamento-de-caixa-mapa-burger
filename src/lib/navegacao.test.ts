import { describe, expect, it } from 'vitest'
import { lugarAtual, lugarNoCelular, NOMES, ROTAS, type Lugar } from './navegacao'
import { passosAte } from './rolagem'

describe('qual item do menu fica aceso', () => {
  it('a noite é um lugar só: as três abas e a contagem do estoque', () => {
    for (const tela of ['/novo', '/relatorios/novo', '/enviar', '/estoque']) expect(lugarAtual(tela)).toBe('fechar')
  })
  it('telas de dentro acendem o lugar de onde se chega nelas', () => {
    expect(lugarAtual('/fechamento/123')).toBe('historico')
    expect(lugarAtual('/fechamento/123/editar')).toBe('historico')
    expect(lugarAtual('/relatorios/123')).toBe('relatorios')
    expect(lugarAtual('/semanal')).toBe('resumos')
    expect(lugarAtual('/vales/novo')).toBe('vales')
    expect(lugarAtual('/endereco-que-nao-existe')).toBeNull()
  })
  it('cada lugar acende o seu próprio item, e todos têm nome', () => {
    for (const [lugar, rota] of Object.entries(ROTAS)) {
      expect(lugarAtual(rota)).toBe(lugar)
      expect(NOMES[lugar as Lugar]).toBeTruthy()
    }
  })
  it('no celular, os relatórios ficam no Histórico e o acerto fica em Vales', () => {
    expect((['relatorios', 'acerto', 'resumos', null] as const).map(lugarNoCelular)).toEqual(['historico', 'vales', 'resumos', null])
  })
})

describe('voltar para a tela de onde veio', () => {
  const trilha = ['/hoje', '/historico?periodo=7', '/fechamento/1', '/fechamento/1/editar', '/fechamento/1']
  it('conta quantas telas voltar até a última vez que passou por lá', () => {
    expect(passosAte('/historico', trilha, 4)).toBe(3)
    expect(passosAte('/hoje', trilha, 4)).toBe(4)
    expect(passosAte('/fechamento/1', trilha, 3)).toBe(1)
  })
  it('null quando não passou por lá (abriu direto pelo link)', () => {
    expect(passosAte('/vales', trilha, 4)).toBeNull()
    expect(passosAte('/historico', trilha, 0)).toBeNull()
    expect(passosAte('/historico', [], 3)).toBeNull()
  })
  it('com a busca no endereço, só vale a mesma busca', () => {
    expect(passosAte('/vales?mes=2026-10', ['/vales?mes=2026-11', '/vales/novo'], 1)).toBeNull()
    expect(passosAte('/vales?mes=2026-11', ['/vales?mes=2026-11', '/vales/novo'], 1)).toBe(1)
  })
})
