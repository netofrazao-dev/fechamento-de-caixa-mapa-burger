import type { EstoqueItem, EstoqueSnapshot } from '../types/fechamento'
import { normalizarNome } from './vales'

/**
 * Contagem das bebidas ("Estoque quente"). Só o que foi contado fica guardado; o que falta contar
 * é a diferença para a lista de produtos ativos do cadastro.
 */

export interface LinhaEstoque {
  produto: string
  /** null = ainda não contado; 0 = contaram e não tem. */
  quantidade: number | null
  /** Produto que foi desativado no cadastro, mas tem contagem salva neste relatório. */
  desativado: boolean
}

/** Quantidade contada (null = não contado). Nos relatórios antigos, 0 era o mesmo que não contado. */
export function quantidadeContada(i: EstoqueItem | undefined): number | null {
  if (!i) return null
  return i.quantidade > 0 ? i.quantidade : i.contado ? 0 : null
}

/** O item como fica guardado. */
export function itemContado(produto: string, quantidade: number): EstoqueItem {
  return quantidade > 0 ? { produto, quantidade } : { produto, quantidade: 0, contado: true }
}

/**
 * Linhas da contagem:
 * - todos os produtos ativos, na ordem do cadastro (com a quantidade já contada, se houver);
 * - depois, os produtos que foram desativados mas têm quantidade neste relatório
 *   (assim um relatório antigo nunca perde o que foi contado).
 */
export function montarLinhasEstoque(salvos: EstoqueItem[], ativos: string[]): LinhaEstoque[] {
  const porNome = new Map<string, EstoqueItem>()
  for (const s of salvos) porNome.set(normalizarNome(s.produto), s)

  const linhas: LinhaEstoque[] = []
  const usados = new Set<string>()
  for (const nome of ativos) {
    const chave = normalizarNome(nome)
    if (usados.has(chave)) continue
    usados.add(chave)
    linhas.push({ produto: nome, quantidade: quantidadeContada(porNome.get(chave)), desativado: false })
  }
  for (const s of salvos) {
    const chave = normalizarNome(s.produto)
    if (usados.has(chave) || !(s.quantidade > 0)) continue
    usados.add(chave)
    linhas.push({ produto: s.produto, quantidade: s.quantidade, desativado: true })
  }
  return linhas
}

/** A contagem depois de mudar um produto (null = volta a ficar sem contar). */
export function comQuantidade(linhas: LinhaEstoque[], produto: string, quantidade: number | null): EstoqueSnapshot {
  return {
    itens: linhas.flatMap((l) => {
      const q = l.produto === produto ? quantidade : l.quantidade
      // Produto desativado que foi zerado sai do relatório.
      return q === null || (l.desativado && q === 0) ? [] : [itemContado(l.produto, q)]
    }),
  }
}

export interface ProgressoEstoque {
  /** Produtos ativos já contados (os com zero também). */
  contados: number
  /** Produtos ativos. */
  total: number
  /** Soma das unidades contadas. */
  unidades: number
  /** Nomes dos que faltam contar, na ordem da lista. */
  faltam: string[]
}

export function progressoEstoque(linhas: LinhaEstoque[]): ProgressoEstoque {
  const ativas = linhas.filter((l) => !l.desativado)
  const faltam = ativas.filter((l) => l.quantidade === null).map((l) => l.produto)
  return {
    contados: ativas.length - faltam.length,
    total: ativas.length,
    unidades: linhas.reduce((a, l) => a + (l.quantidade ?? 0), 0),
    faltam,
  }
}

/** O próximo ainda sem contar depois deste (dá a volta na lista). null = não falta nenhum outro. */
export function proximoSemContar(linhas: LinhaEstoque[], produto: string | null): string | null {
  const i = linhas.findIndex((l) => l.produto === produto)
  const ordem = [...linhas.slice(i + 1), ...linhas.slice(0, Math.max(i, 0))]
  return ordem.find((l) => l.quantidade === null)?.produto ?? null
}

/** "8 de 15 contados", "Tudo contado · 212 unidades" ou "Nada contado". */
export function resumoProgresso({ contados, total, unidades }: ProgressoEstoque): string {
  if (contados === 0) return 'Nada contado'
  if (contados < total) return `${contados} de ${total} contados`
  return `Tudo contado · ${unidades} unidade${unidades === 1 ? '' : 's'}`
}
