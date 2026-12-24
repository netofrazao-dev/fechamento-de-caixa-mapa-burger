import { supabase } from './supabase'
import type { Funcionario } from '../types/fechamento'

interface FuncionarioRow {
  id: string
  nome: string
  ativo?: boolean | null
  fecha_caixa?: boolean | null
}

const paraFuncionario = (r: FuncionarioRow): Funcionario => ({
  id: r.id,
  nome: r.nome,
  ativo: r.ativo !== false,
  fechaCaixa: r.fecha_caixa === true,
})

/** Funcionários em ordem alfabética. Por padrão só os ativos. */
export async function listarFuncionarios(opts?: { incluirInativos?: boolean }): Promise<Funcionario[]> {
  // select('*') funciona com ou sem as colunas mais novas (antes/depois das migrações)
  const { data, error } = await supabase.from('funcionarios').select('*').order('nome')
  if (error) throw error
  const todos = (data as FuncionarioRow[]).map(paraFuncionario)
  return opts?.incluirInativos ? todos : todos.filter((f) => f.ativo)
}

/** Nomes para "quem está fechando o caixa": os marcados no cadastro (ninguém marcado: todos os ativos). */
export async function listarQuemFechaCaixa(): Promise<string[]> {
  const ativos = await listarFuncionarios()
  const marcados = ativos.filter((f) => f.fechaCaixa)
  return (marcados.length > 0 ? marcados : ativos).map((f) => f.nome)
}

export async function criarFuncionario(nome: string): Promise<Funcionario> {
  const { data, error } = await supabase
    .from('funcionarios')
    .insert({ nome: nome.trim().replace(/\s+/g, ' ') })
    .select('*')
    .single()
  if (error) throw error
  return paraFuncionario(data as FuncionarioRow)
}

export async function atualizarFuncionario(
  id: string,
  campos: { nome?: string; ativo?: boolean; fechaCaixa?: boolean },
): Promise<Funcionario> {
  const linha: Record<string, unknown> = {}
  if (campos.nome !== undefined) linha.nome = campos.nome.trim().replace(/\s+/g, ' ')
  if (campos.ativo !== undefined) linha.ativo = campos.ativo
  if (campos.fechaCaixa !== undefined) linha.fecha_caixa = campos.fechaCaixa
  const { data, error } = await supabase.from('funcionarios').update(linha).eq('id', id).select('*').single()
  if (error) throw error
  return paraFuncionario(data as FuncionarioRow)
}
