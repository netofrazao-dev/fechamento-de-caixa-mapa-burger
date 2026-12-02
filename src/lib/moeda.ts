/**
 * Leitura e escrita de valores em reais no jeito brasileiro.
 * Aceita "12,50", "12.50", "1.234,56", "R$ 1.234,56", "1234".
 * Nunca devolve negativo nem mais de 2 casas decimais.
 */

export function arredondarCentavos(valor: number): number {
  if (!Number.isFinite(valor)) return 0
  const r = Math.round((valor + Number.EPSILON) * 100) / 100
  return r === 0 ? 0 : r // sem "-0" (aparecia como "-R$ 0,00")
}

/**
 * Limpa o que a pessoa está digitando: só números, pontos e UMA vírgula, no
 * máximo 2 casas depois da vírgula. Os pontos ficam como foram digitados (podem
 * ser de milhar, "1.446,50", ou a vírgula decimal digitada com ponto, "12.50");
 * quem decide o que eles são é `lerMoeda`. Antes o ponto virava vírgula na hora,
 * e "1.446,50" digitado no PC virava R$ 1,44.
 */
export function sanitizarDigitacao(texto: string): string {
  const t = (texto ?? '').replace(/[^\d.,]/g, '')
  const i = t.indexOf(',')
  if (i >= 0) {
    const inteiro = t.slice(0, i)
    const decimal = t.slice(i + 1).replace(/[.,]/g, '').slice(0, 2)
    return `${inteiro},${decimal}`
  }
  // Sem vírgula: mais de 3 dígitos depois do último ponto só pode ser decimal (corta em 2 casas).
  const ultimo = t.lastIndexOf('.')
  if (ultimo >= 0 && t.length - ultimo - 1 > 3) return t.slice(0, ultimo + 3)
  return t
}

/**
 * Converte texto em número. Vazio = 0. Texto sem número = null.
 * Com vírgula, os pontos são de milhar. Sem vírgula, o último ponto é de milhar
 * se vier seguido de exatamente 3 dígitos ("1.234"), senão é a vírgula decimal ("12.5").
 */
export function lerMoeda(texto: string): number | null {
  const limpo = sanitizarDigitacao(texto)
  let numero: string
  const virgula = limpo.indexOf(',')
  if (virgula >= 0) {
    numero = `${limpo.slice(0, virgula).replace(/\./g, '')}.${limpo.slice(virgula + 1)}`
  } else {
    const ultimo = limpo.lastIndexOf('.')
    const depois = ultimo >= 0 ? limpo.slice(ultimo + 1) : ''
    numero =
      ultimo < 0 || depois.length === 3
        ? limpo.replace(/\./g, '')
        : `${limpo.slice(0, ultimo).replace(/\./g, '')}.${depois}`
  }
  if (numero === '' || numero === '.') return 0
  const n = Number(numero.startsWith('.') ? `0${numero}` : numero)
  if (!Number.isFinite(n)) return null
  // O banco guarda até R$ 9.999.999.999,99; um valor assim no caixa só pode ser zeros a mais.
  return arredondarCentavos(Math.min(Math.max(0, n), VALOR_MAXIMO))
}

/** Maior valor aceito num campo de dinheiro (evita erro do banco com zeros a mais). */
export const VALOR_MAXIMO = 99_999_999.99

/** Valor pra mostrar no campo enquanto edita: 12.5 -> "12,50"; 0 -> "". */
export function textoParaEdicao(valor: number): string {
  if (!Number.isFinite(valor) || valor === 0) return ''
  return arredondarCentavos(valor).toFixed(2).replace('.', ',')
}

/** Valor pra mostrar no campo parado: 1234.5 -> "1.234,50"; 0 -> "". */
export function textoFormatado(valor: number): string {
  if (!Number.isFinite(valor) || valor === 0) return ''
  return arredondarCentavos(valor).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
