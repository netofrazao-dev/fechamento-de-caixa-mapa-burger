import { ROTA_ESTOQUE, ROTAS_NOITE } from './noite'

/**
 * Para onde dá para ir no menu e qual item fica aceso em cada tela. No celular o menu fica embaixo,
 * só com o principal; no computador fica do lado, com tudo.
 */

export type Lugar = 'inicio' | 'fechar' | 'historico' | 'relatorios' | 'resumos' | 'vales' | 'acerto' | 'cadastros' | 'ajuda'

export const ROTAS: Record<Lugar, string> = {
  inicio: '/hoje',
  fechar: ROTAS_NOITE.fechamento,
  historico: '/historico',
  relatorios: '/relatorios',
  resumos: '/mensal',
  vales: '/vales',
  acerto: '/acerto',
  cadastros: '/cadastros',
  ajuda: '/ajuda',
}

/** As três abas da noite e a contagem do estoque, que abre por cima delas: é tudo uma tela só. */
export const TELAS_DA_NOITE = [...Object.values(ROTAS_NOITE), ROTA_ESTOQUE]

/** Título de cada lugar na aba do navegador e no menu do computador. */
export const NOMES: Record<Lugar, string> = {
  inicio: 'Início',
  fechar: 'Fechar o caixa',
  historico: 'Histórico',
  relatorios: 'Relatórios',
  resumos: 'Resumos',
  vales: 'Vales',
  acerto: 'Acerto do mês',
  cadastros: 'Cadastros',
  ajuda: 'Ajuda',
}

/** Telas que são duas visões da mesma coisa: viram abas no alto. */
export const ABAS_HISTORICO = [
  { para: ROTAS.historico, texto: 'Noites' },
  { para: ROTAS.relatorios, texto: 'Relatórios' },
]
export const ABAS_RESUMOS = [
  { para: '/semanal', texto: 'Semana' },
  { para: ROTAS.resumos, texto: 'Mês' },
]
export const abasDosFuncionarios = (mes: string) => [
  { para: `${ROTAS.vales}?mes=${mes}`, texto: 'Vales' },
  { para: `${ROTAS.acerto}?mes=${mes}`, texto: 'Acerto do mês' },
]

/** Em que lugar do menu a pessoa está (null = nenhum, ex.: endereço que não existe). */
export function lugarAtual(pathname: string): Lugar | null {
  if (TELAS_DA_NOITE.includes(pathname)) return 'fechar'
  if (pathname.startsWith('/fechamento/')) return 'historico'
  if (pathname === '/semanal') return 'resumos'
  const direto = (Object.entries(ROTAS) as [Lugar, string][]).find(([, rota]) => pathname === rota || pathname.startsWith(`${rota}/`))
  return direto?.[0] ?? null
}

/** No menu do celular, os relatórios ficam dentro do Histórico e o acerto dentro de Vales. */
export function lugarNoCelular(lugar: Lugar | null): Lugar | null {
  if (lugar === 'relatorios') return 'historico'
  return lugar === 'acerto' ? 'vales' : lugar
}
