import { useEffect, useState } from 'react'
import { buscarPrintsDoFechamento, type PrintsFechamento } from './fechamentoService'
import { NOMES_PRINTS } from './mesclagem'
import type { Fechamento } from '../types/fechamento'

export interface PrintSalvo {
  nome: string
  dataUrl: string
}

/** Prints que existem, com o nome de cada um, na ordem do PDF. */
export function listaDePrints(p: PrintsFechamento | null | undefined, nomes: { imagem1: string; imagem2: string } = NOMES_PRINTS): PrintSalvo[] {
  return (['imagem1', 'imagem2'] as const).flatMap((k) => (p?.[k] ? [{ nome: nomes[k], dataUrl: p[k] }] : []))
}

/** Prints do fechamento salvo: busca de novo só quando ele muda. undefined = buscando. */
export function usePrintsDoFechamento(f: Pick<Fechamento, 'id' | 'updatedAt'> | null): { prints: PrintsFechamento | undefined; erro: boolean } {
  const chave = f ? `${f.id}|${f.updatedAt ?? ''}` : null
  const id = f?.id
  const [estado, setEstado] = useState<{ chave: string; prints?: PrintsFechamento } | null>(null)
  useEffect(() => {
    if (!chave || !id) return
    let ativo = true
    buscarPrintsDoFechamento(id)
      .then((prints) => ativo && setEstado({ chave, prints }))
      .catch(() => ativo && setEstado({ chave }))
    return () => {
      ativo = false
    }
  }, [chave, id])
  const atual = estado?.chave === chave ? estado : null
  return { prints: atual?.prints, erro: Boolean(atual && !atual.prints) }
}
