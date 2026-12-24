import { useEffect } from 'react'

/** Sem ninguém tocar por esse tempo, o celular volta a poder apagar a tela (não gasta a bateria à toa). */
const PARADO_MS = 3 * 60_000

/**
 * Não deixa a tela do celular apagar sozinha enquanto este componente está aberto e em uso (contando
 * bebidas, a pessoa passa um tempo sem tocar nela). Onde o navegador não permite, não faz nada.
 */
export function useTelaAcesa(): void {
  useEffect(() => {
    const api = navigator.wakeLock
    if (!api) return
    let trava: WakeLockSentinel | null = null
    let pedindo = false
    let saiu = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const soltar = () => {
      void trava?.release().catch(() => undefined)
      trava = null
    }
    const acender = async () => {
      clearTimeout(timer)
      timer = setTimeout(soltar, PARADO_MS)
      if (pedindo || document.visibilityState !== 'visible' || (trava && !trava.released)) return
      pedindo = true
      try {
        trava = await api.request('screen')
        if (saiu) soltar()
      } catch {
        // bateria fraca ou navegador sem suporte: a tela apaga no tempo normal
      } finally {
        pedindo = false
      }
    }
    const aoMexer = () => void acender()

    aoMexer()
    document.addEventListener('pointerdown', aoMexer)
    // Trocar de aplicativo solta a trava: pede de novo ao voltar.
    document.addEventListener('visibilitychange', aoMexer)
    return () => {
      saiu = true
      clearTimeout(timer)
      document.removeEventListener('pointerdown', aoMexer)
      document.removeEventListener('visibilitychange', aoMexer)
      soltar()
    }
  }, [])
}
