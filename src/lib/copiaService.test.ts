import { describe, expect, it } from 'vitest'
import { TABELAS } from './copiaService'

// Compara a cópia baixada no aparelho com o próprio SQL do banco: coluna ou
// tabela nova que ficar de fora da cópia faz este teste falhar.
const SQL = import.meta.glob<string>('../../supabase/*.sql', { query: '?raw', import: 'default', eager: true })
const arquivos = Object.values(SQL)

describe('cópia de segurança baixada', () => {
  it('relatórios sem prints levam todas as colunas do banco, menos as imagens', () => {
    const criacao = arquivos.map((s) => s.match(/create table if not exists public\.relatorios \(([\s\S]*?)\n\);/)?.[1]).find(Boolean) ?? ''
    const doBanco = new Set([...criacao.matchAll(/^\s+([a-z_0-9]+) (?:uuid|date|numeric|integer|jsonb|text|timestamptz)/gm)].map((m) => m[1]))
    for (const s of arquivos) {
      for (const m of s.matchAll(/alter table public\.relatorios\s+add column if not exists ([a-z_0-9]+)/g)) doBanco.add(m[1])
    }
    expect(doBanco).toContain('estoque_quente')
    expect(doBanco).toContain('turno')
    expect(doBanco.delete('imagem1') && doBanco.delete('imagem2')).toBe(true)

    const naCopia = TABELAS.find((t) => t.nome === 'relatorios')?.colunasSemImagens?.split(',').map((c) => c.trim()) ?? []
    expect([...naCopia].sort()).toEqual([...doBanco].sort())
  })

  it('tem as mesmas tabelas da cópia automática do banco', () => {
    const listas = arquivos
      .flatMap((s) => [...s.matchAll(/foreach v_chave in array array\[([\s\S]*?)\]/g)])
      .map((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]))
    const maisCompleta = listas.reduce((a, b) => (b.length > a.length ? b : a), [])
    expect(maisCompleta.length).toBeGreaterThan(0)
    expect(TABELAS.map((t) => t.nome).sort()).toEqual([...maisCompleta].sort())
  })
})
