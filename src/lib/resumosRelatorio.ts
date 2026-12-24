import type { ConsumoItem, EstoqueSnapshot, Sangria, Vale } from '../types/fechamento'
import { formatarMoeda } from './calculations'
import { montarLinhasEstoque, progressoEstoque, quantidadeContada, resumoProgresso } from './estoque'
import { resumoSangrias } from './sangrias'
import { plural } from './texto'

/** Resumo de cada parte do relatório numa linha (seção fechada e conferência antes de enviar). */

function somarConsumo(itens: ConsumoItem[]): number {
  return Math.round(itens.reduce((a, c) => a + (Number(c.valor) || 0) * 100, 0)) / 100
}

/** Linhas com alguma coisa escrita (as em branco não são salvas). */
function linhasDeConsumo(itens: ConsumoItem[]): ConsumoItem[] {
  return itens.filter((c) => c.pessoa.trim() || c.item.trim() || c.valor > 0)
}

/** "2 lançamentos · R$ 35,00" ou o texto de quando não tem nada ("Nenhum"). */
export function resumoConsumo(itens: ConsumoItem[], nada: string): string {
  const linhas = linhasDeConsumo(itens)
  return linhas.length > 0 ? `${plural(linhas.length, 'lançamento')} · ${formatarMoeda(somarConsumo(linhas))}` : nada
}

/** "Sangrias R$ 142,50 · 1 vale · PIX R$ 80,00". */
export function resumoSecaoSangrias(sangrias: Sangria[], vales: Vale[]): string {
  if (sangrias.length === 0 && vales.length === 0) return 'Nenhuma'
  const r = resumoSangrias(sangrias, vales)
  const partes = [`Sangrias ${formatarMoeda(r.totalSangrias)}`]
  if (r.vales.length > 0) partes.push(plural(r.vales.length, 'vale'))
  if (r.pix.length > 0) partes.push(`PIX ${formatarMoeda(r.totalPix)}`)
  if (sangriaSemMotivo(sangrias)) partes.push('falta motivo')
  return partes.join(' · ')
}

/** Tem sangria com valor e sem o motivo escrito? (não deixa salvar) */
export function sangriaSemMotivo(sangrias: Sangria[]): boolean {
  return sangrias.some((s) => s.valor > 0 && !s.motivo.trim())
}

/** "8 de 15 contados". `ativos` null = a lista de produtos do cadastro ainda não chegou. */
export function resumoEstoque(estoque: EstoqueSnapshot, ativos: string[] | null): string {
  if (ativos) return resumoProgresso(progressoEstoque(montarLinhasEstoque(estoque.itens, ativos)))
  const contados = estoque.itens.filter((i) => quantidadeContada(i) !== null).length
  return contados > 0 ? `${contados} contado${contados === 1 ? '' : 's'}` : 'Nada contado'
}
