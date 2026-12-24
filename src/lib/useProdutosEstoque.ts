import { useEffect, useState } from 'react'
import { nomesProdutosAtivos } from './produtoEstoqueService'
import { PRODUTOS_ESTOQUE_PADRAO } from './produtos'
import { useAtualizacaoAutomatica } from './useAtualizarAoVoltar'

const CHAVE = 'mapa-burger-produtos-estoque'

export interface ProdutosEstoque {
  /** Nomes dos produtos ativos, na ordem da contagem. null = buscando pela primeira vez neste aparelho. */
  nomes: string[] | null
  aviso: string | null
}

/** A última lista que este aparelho viu: contar longe do Wi-Fi mostra os produtos certos. */
function listaGuardada(): string[] | null {
  try {
    const l = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as unknown
    return Array.isArray(l) && l.length > 0 && l.every((x) => typeof x === 'string') ? l : null
  } catch {
    return null
  }
}

function guardarLista(nomes: string[]) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(nomes))
  } catch {
    // sem espaço: busca de novo da próxima vez
  }
}

/** Produtos que entram na contagem do estoque (mostra na hora a última lista e confere com o cadastro). */
export function useProdutosEstoque(): ProdutosEstoque {
  const [estado, setEstado] = useState<ProdutosEstoque>(() => ({ nomes: listaGuardada(), aviso: null }))
  const versao = useAtualizacaoAutomatica()

  useEffect(() => {
    let ativo = true
    nomesProdutosAtivos()
      .then(({ nomes, daListaAntiga }) => {
        if (!ativo) return
        if (!daListaAntiga) guardarLista(nomes)
        setEstado({
          nomes,
          aviso: daListaAntiga ? 'Lista antiga de produtos: rode a migração v8 no Supabase para poder ativar e desativar.' : null,
        })
      })
      .catch(() => {
        if (!ativo) return
        setEstado((atual) =>
          atual.nomes ? atual : { nomes: PRODUTOS_ESTOQUE_PADRAO, aviso: 'Sem internet para buscar os produtos do cadastro: esta é a lista padrão.' },
        )
      })
    return () => {
      ativo = false
    }
  }, [versao])

  return estado
}
