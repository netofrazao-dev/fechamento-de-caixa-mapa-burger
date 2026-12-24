import { useCallback, useEffect, useState } from 'react'
import { listarRascunhosAbertos, rascunhosDoAparelho, type RascunhoAberto } from './rascunhosAbertos'
import { useAtualizacaoAutomatica } from './useAtualizarAoVoltar'

/** O que foi começado e ainda não foi salvo, deste aparelho e dos outros (confere sozinho de tempos em tempos). */
export function useRascunhosAbertos(intervaloMs = 120_000): { rascunhos: RascunhoAberto[]; tirar: (chave: string) => void } {
  const [rascunhos, setRascunhos] = useState<RascunhoAberto[]>(rascunhosDoAparelho)
  const versao = useAtualizacaoAutomatica(intervaloMs)
  useEffect(() => {
    let ativo = true
    listarRascunhosAbertos().then((l) => ativo && setRascunhos(l))
    return () => {
      ativo = false
    }
  }, [versao])
  const tirar = useCallback((chave: string) => setRascunhos((l) => l.filter((r) => r.chave !== chave)), [])
  return { rascunhos, tirar }
}
