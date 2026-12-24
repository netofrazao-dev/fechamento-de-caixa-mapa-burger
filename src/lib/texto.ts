/**
 * Remove acentos, til, cedilha etc. Usado só nas impressões térmicas
 * (recibo do fechamento e do relatório diário), porque alguns caracteres
 * acentuados somem/bugam ao imprimir nessas impressoras.
 */
export function semAcento(texto: string): string {
  return (texto ?? '')
    .replace(/[\u00a0\u202f\u2007]/g, ' ') // espaço "inquebrável" (ex.: "R$ 10,00") vira espaço comum
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\t\n\r -~]/g, '') // fica só o texto comum (ASCII imprimível + quebras de linha)
}

/** Quantidade com a palavra certa: "1 dia", "3 dias". `varios` só quando o plural não é com "s". */
export function plural(n: number, um: string, varios = `${um}s`): string {
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`
}

/** "dezembro de 2026" → "Dezembro de 2026". */
export function maiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}
