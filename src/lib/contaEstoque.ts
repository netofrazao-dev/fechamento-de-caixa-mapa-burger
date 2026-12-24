/**
 * A conta feita no teclado da contagem: "12", "3 × 12" (três fardos de doze) ou "3 × 12 + 5".
 * Fica num texto simples ("3*12+5"), para mostrar na tela e calcular na hora.
 */

export type TeclaConta = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '+' | '*' | 'apagar'

export interface Conta {
  texto: string
  /** O número que já estava contado, ainda sem mexer: digitar troca ele; "+" e "×" continuam a partir dele. */
  intacta: boolean
}

const DIGITOS = 4
/** Limite da conta inteira (evita um número absurdo por engano). */
const MAXIMO = 99_999
const TAMANHO = 24

const ehOperador = (c: string | undefined) => c === '+' || c === '*'

export const contaVazia: Conta = { texto: '', intacta: false }

export function contaDe(quantidade: number | null): Conta {
  return quantidade === null ? contaVazia : { texto: String(quantidade), intacta: true }
}

export function teclar(conta: Conta, tecla: TeclaConta): Conta {
  const { texto, intacta } = conta
  if (tecla === 'apagar') return { texto: texto.slice(0, -1), intacta: false }
  if (tecla === '+' || tecla === '*') {
    if (!texto) return conta
    const base = ehOperador(texto.at(-1)) ? texto.slice(0, -1) : texto
    return base.length >= TAMANHO ? conta : { texto: base + tecla, intacta: false }
  }
  if (intacta) return { texto: tecla, intacta: false }
  const inicio = Math.max(texto.lastIndexOf('+'), texto.lastIndexOf('*')) + 1
  const numero = texto.slice(inicio)
  // Zero à esquerda não conta: "0" e depois "5" vira 5.
  const novo = numero === '0' ? tecla : numero + tecla
  if (novo.length > DIGITOS || inicio + novo.length > TAMANHO) return conta
  const proxima = { texto: texto.slice(0, inicio) + novo, intacta: false }
  return (valorDaConta(proxima.texto) ?? 0) > MAXIMO ? conta : proxima
}

/** Resultado da conta (a multiplicação vem antes). Um "+" ou "×" sobrando no fim é ignorado. null = nada digitado. */
export function valorDaConta(texto: string): number | null {
  const limpo = texto.replace(/[+*]+$/, '')
  if (!limpo) return null
  return limpo.split('+').reduce((soma, parte) => soma + parte.split('*').reduce((a, n) => a * Number(n), 1), 0)
}

/** "3*12+5" → "3 × 12 + 5". */
export function mostrarConta(texto: string): string {
  return texto.replace(/\*/g, ' × ').replace(/\+/g, ' + ').trimEnd()
}

/** Tem conta para mostrar o resultado (e não só um número)? */
export const temOperacao = (texto: string): boolean => /[+*]/.test(texto)
