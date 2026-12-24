import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { mensagemErroAoBuscar } from './erros'
import { lembrado, lembrar } from './memoria'
import { useAtualizacaoAutomatica, veioDaAtualizacao } from './useAtualizarAoVoltar'

export interface DadosDaTela<T> {
  dados: T | null
  erro: string | null
  /** Primeira busca: ainda não há nada para mostrar. */
  carregando: boolean
  /** Busca de novo ("Tentar de novo", ou depois de mudar alguma coisa). */
  recarregar: () => void
  /** Mostra na hora o que acabou de mudar aqui, sem esperar buscar de novo. */
  trocar: (dados: T) => void
}

/**
 * Busca os dados de uma tela e mantém atualizado sozinho (ao voltar para o app e de tempos em tempos:
 * o que foi feito no outro aparelho aparece).
 *
 * `chave` diz o que está sendo mostrado (ex.: "vales|2026-12"): trocar a chave busca de novo, e uma
 * chave já vista aparece na hora. null = não busca (ex.: período inválido).
 * A atualização automática que falha não mexe na tela.
 */
export function useDados<T>(
  chave: string | null,
  buscar: (automatica: boolean) => Promise<T>,
  { erro: frase, intervaloMs }: { erro: string; intervaloMs?: number },
): DadosDaTela<T> {
  const [resposta, setResposta] = useState<{ chave: string; dados: T } | null>(null)
  const [falha, setFalha] = useState<{ chave: string; mensagem: string } | null>(null)
  const [tentativa, setTentativa] = useState(0)
  const versaoAuto = useAtualizacaoAutomatica(intervaloMs)
  const vistaAuto = useRef(versaoAuto)

  const funcao = useRef(buscar)
  const textoErro = useRef(frase)
  useEffect(() => {
    funcao.current = buscar
    textoErro.current = frase
  })

  useEffect(() => {
    if (chave === null) return
    let ativo = true
    const automatica = veioDaAtualizacao(vistaAuto, versaoAuto)
    funcao
      .current(automatica)
      .then((dados) => {
        if (!ativo) return
        lembrar(chave, dados)
        setFalha(null)
        setResposta({ chave, dados })
      })
      .catch((e) => {
        if (ativo && !automatica) setFalha({ chave, mensagem: mensagemErroAoBuscar(e, textoErro.current) })
      })
    return () => {
      ativo = false
    }
  }, [chave, tentativa, versaoAuto])

  const guardado = useMemo(() => (chave === null ? null : lembrado<T>(chave)), [chave])
  const dados = resposta && resposta.chave === chave ? resposta.dados : guardado
  const erro = falha && falha.chave === chave ? falha.mensagem : null
  const recarregar = useCallback(() => {
    setFalha(null)
    setTentativa((t) => t + 1)
  }, [])
  const trocar = useCallback(
    (novos: T) => {
      if (chave === null) return
      setFalha(null)
      setResposta({ chave, dados: novos })
    },
    [chave],
  )
  return { dados, erro, carregando: chave !== null && !dados && !erro, recarregar, trocar }
}
