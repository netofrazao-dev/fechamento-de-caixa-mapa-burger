import { useCallback, useState } from 'react'
import { copiarTexto } from './copiar'

/** copiada = acabou de copiar; mudou = o texto mudou depois de copiado; falhou = o navegador não deixou. */
export type SituacaoCopia = 'copiada' | 'mudou' | 'falhou' | null

/**
 * Copiar a mensagem escrita. Lembra o que foi copiado: se alguma coisa mudar depois (aqui ou no outro
 * aparelho), a tela avisa que é preciso copiar de novo. `texto` = a mensagem de agora (null = não está na tela).
 */
export function useCopia(texto: string | null) {
  const [copia, setCopia] = useState<{ texto: string | null; agora: boolean }>({ texto: null, agora: false })
  const [falhou, setFalhou] = useState(false)

  const copiar = useCallback(async (mensagem: string) => {
    const copiou = await copiarTexto(mensagem)
    setFalhou(!copiou)
    if (copiou) setCopia({ texto: mensagem, agora: true })
    return copiou
  }, [])
  /** Fez outra coisa: não precisa mais dizer que copiou (mas continua sabendo o que foi copiado). */
  const limparAviso = useCallback(() => {
    setFalhou(false)
    setCopia((c) => (c.agora ? { ...c, agora: false } : c))
  }, [])

  const mudou = copia.texto !== null && texto !== null && copia.texto !== texto
  const situacao: SituacaoCopia = falhou ? 'falhou' : mudou ? 'mudou' : copia.agora ? 'copiada' : null
  return { copiar, limparAviso, situacao, jaCopiou: copia.texto !== null }
}
