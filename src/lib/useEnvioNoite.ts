import { useCallback, useEffect, useState } from 'react'
import { buscarEnvio, envioDoAparelho, registrarEnvio, type EnvioNoite } from './envioNoite'
import { useAtualizacaoAutomatica } from './useAtualizarAoVoltar'

interface Envio {
  envio: EnvioNoite | null
  /** Já perguntou para a nuvem pelo menos uma vez (antes disso, não ter envio não quer dizer que falta). */
  conferido: boolean
  registrar: (e: Omit<EnvioNoite, 'em'>) => void
}

/** Se a noite já foi enviada (neste ou em outro aparelho). Confere sozinho de tempos em tempos. */
export function useEnvioNoite(dia: string, intervaloMs = 120_000): Envio {
  const [estado, setEstado] = useState(() => ({ dia, envio: envioDoAparelho(dia), conferido: false }))
  const versao = useAtualizacaoAutomatica(intervaloMs)
  useEffect(() => {
    let ativo = true
    buscarEnvio(dia).then((envio) => ativo && setEstado({ dia, envio, conferido: true }))
    return () => {
      ativo = false
    }
  }, [dia, versao])

  const registrar = useCallback((e: Omit<EnvioNoite, 'em'>) => {
    const envio = { ...e, em: new Date().toISOString() }
    setEstado({ dia: envio.dia, envio, conferido: true })
    void registrarEnvio(envio)
  }, [])

  const doDia = estado.dia === dia
  return { envio: doDia ? estado.envio : null, conferido: doDia && estado.conferido, registrar }
}
