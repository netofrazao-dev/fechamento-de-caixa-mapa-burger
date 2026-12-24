import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/**
 * Altura em que cada tela estava e por onde a pessoa passou. Assim "voltar" devolve a lista do jeito
 * que ela estava (no mesmo ponto, com o mesmo período e a mesma busca), e uma tela nova abre do começo.
 */
const CHAVE = 'mapa-burger-rolagem'

function guardadas(): Map<string, number> {
  try {
    return new Map(JSON.parse(sessionStorage.getItem(CHAVE) ?? '[]') as [string, number][])
  } catch {
    return new Map()
  }
}

const alturas = guardadas()
/** Endereço de cada entrada do histórico do navegador (o React Router numera as entradas). */
const trilha: string[] = []

const posicao = () => (window.history.state as { idx?: number } | null)?.idx ?? 0

/** Quantas telas voltar para chegar na última vez que esteve em `endereco` (null = não passou por lá). */
export function passosAte(endereco: string, passadas: string[] = trilha, aqui: number = posicao()): number | null {
  const [caminho, busca] = endereco.split('?')
  for (let i = aqui - 1; i >= 0; i--) {
    const [c, b] = (passadas[i] ?? '').split('?')
    if (c === caminho && (busca === undefined || b === busca)) return aqui - i
  }
  return null
}

/** Desce até `alvo` assim que a tela tiver esse tamanho (a lista pode ainda estar chegando). */
function descerAte(alvo: number): () => void {
  const cabe = () => document.documentElement.scrollHeight - window.innerHeight >= alvo - 2
  window.scrollTo(0, alvo)
  if (cabe()) return () => undefined
  const parar = () => {
    observador.disconnect()
    clearTimeout(limite)
    for (const e of ['wheel', 'touchstart', 'keydown'] as const) window.removeEventListener(e, parar)
  }
  const observador = new ResizeObserver(() => {
    window.scrollTo(0, alvo)
    if (cabe()) parar()
  })
  observador.observe(document.body)
  // Demorou demais, ou a pessoa já começou a mexer: deixa como está.
  const limite = setTimeout(parar, 4000)
  for (const e of ['wheel', 'touchstart', 'keydown'] as const) window.addEventListener(e, parar, { passive: true })
  return parar
}

/** Cuida da rolagem ao trocar de tela. `mesmaTela` = endereços que são partes de uma tela só (cada uma cuida da sua). */
export function useRolagemDasTelas(mesmaTela: (de: string, para: string) => boolean): void {
  const { key, pathname, search, hash } = useLocation()
  const tipo = useNavigationType()
  const anterior = useRef<{ key: string; pathname: string } | null>(null)

  useLayoutEffect(() => {
    trilha[posicao()] = pathname + search
  }, [key, pathname, search])

  // (A primeira tela aberta tem sempre a mesma chave: o endereço diz qual é.)
  const tela = `${key}|${pathname}`
  useLayoutEffect(() => {
    const guardar = () => {
      alturas.set(tela, Math.round(window.scrollY))
    }
    window.addEventListener('scroll', guardar, { passive: true })
    return () => window.removeEventListener('scroll', guardar)
  }, [tela])

  useLayoutEffect(() => {
    const antes = anterior.current
    anterior.current = { key, pathname }
    if (antes?.key === key) return
    if (antes && (antes.pathname === pathname || mesmaTela(antes.pathname, pathname))) return
    // Voltou (ou recarregou a página): continua de onde estava.
    if (tipo === 'POP') return descerAte(alturas.get(tela) ?? 0)
    if (!hash) window.scrollTo(0, 0)
  }, [key, tela, pathname, hash, tipo, mesmaTela])

  useLayoutEffect(() => {
    // Quem volta para a altura certa é o app: o navegador tentaria antes de a lista chegar.
    window.history.scrollRestoration = 'manual'
    const salvar = () => {
      try {
        sessionStorage.setItem(CHAVE, JSON.stringify([...alturas].slice(-50)))
      } catch {
        // sem armazenamento: ao recarregar, a tela abre do começo
      }
    }
    window.addEventListener('pagehide', salvar)
    return () => {
      window.removeEventListener('pagehide', salvar)
      window.history.scrollRestoration = 'auto'
    }
  }, [])
}
