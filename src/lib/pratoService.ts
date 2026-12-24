import { supabase } from './supabase'
import type { Prato } from '../types/fechamento'

interface PratoRow {
  id: string
  nome: string
  ativo?: boolean | null
}

const paraPrato = (r: PratoRow): Prato => ({ id: r.id, nome: r.nome, ativo: r.ativo !== false })

/** Pratos ativos, em ordem alfabética (só nos relatórios antigos da manhã). */
export async function listarPratos(): Promise<Prato[]> {
  const { data, error } = await supabase.from('pratos').select('*').order('nome')
  if (error) throw error
  return (data as PratoRow[]).map(paraPrato).filter((p) => p.ativo)
}

export async function criarPrato(nome: string): Promise<Prato> {
  const { data, error } = await supabase
    .from('pratos')
    .insert({ nome: nome.trim().replace(/\s+/g, ' ') })
    .select('*')
    .single()
  if (error) throw error
  return paraPrato(data as PratoRow)
}
