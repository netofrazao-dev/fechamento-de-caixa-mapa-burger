import { useEffect, useState } from 'react'
import { buscarPrintsDoFechamento, type PrintsFechamento } from './fechamentoService'
import type { Fechamento } from '../types/fechamento'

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
