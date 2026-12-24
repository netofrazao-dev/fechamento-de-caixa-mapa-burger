/**
 * O que cada tela mostrou por último, só enquanto o app está aberto. Voltar para uma tela mostra
 * isso na hora, em vez de "carregando", e a busca de verdade atualiza em seguida (ver useDados).
 */
const memoria = new Map<string, unknown>()

export function lembrar(chave: string, dados: unknown): void {
  memoria.set(chave, dados)
}

export function lembrado<T>(chave: string): T | null {
  return (memoria.get(chave) as T | undefined) ?? null
}

/** Algo mudou no banco (ou a pessoa saiu): o que estava guardado pode estar velho. */
export function esquecerTudo(): void {
  memoria.clear()
}

/** Pedido que muda o banco. Os rascunhos ficam de fora: são gravados o tempo todo e nenhuma lista guarda. */
export function mudaDados(url: string, metodo: string | undefined): boolean {
  const m = (metodo ?? 'GET').toUpperCase()
  return m !== 'GET' && m !== 'HEAD' && url.includes('/rest/v1/') && !url.includes('/rest/v1/rascunhos')
}
