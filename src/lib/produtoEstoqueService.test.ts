import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ordenarProdutosEstoque, type ProdutoEstoque } from './produtoEstoqueService'

const gravados = vi.hoisted(() => [] as [id: string, linha: { ordem: number }][])
vi.mock('./supabase', () => ({
  supabase: { from: () => ({ update: (linha: { ordem: number }) => ({ eq: async (_: string, id: string) => (gravados.push([id, linha]), { error: null }) }) }) },
}))

const produto = (id: string, ordem: number): ProdutoEstoque => ({ id, nome: id, ativo: true, ordem })

describe('ordem da contagem', () => {
  beforeEach(() => void gravados.splice(0))

  it('grava só os produtos que mudaram de lugar', async () => {
    const nova = await ordenarProdutosEstoque([produto('coca', 1), produto('agua', 3), produto('sprite', 2)])
    expect(gravados).toEqual([['agua', { ordem: 2 }], ['sprite', { ordem: 3 }]])
    expect(nova.map((p) => [p.id, p.ordem])).toEqual([['coca', 1], ['agua', 2], ['sprite', 3]])
  })

  it('nada mudou: não grava nada', async () => {
    await ordenarProdutosEstoque([produto('coca', 1), produto('sprite', 2)])
    expect(gravados).toEqual([])
  })
})
