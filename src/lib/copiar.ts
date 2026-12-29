/**
 * Copia um texto, para colar em outro aplicativo. Chame direto no toque, com o texto já pronto: o
 * iPhone não deixa copiar se antes for preciso esperar alguma coisa (salvar, buscar da internet).
 * Devolve false se o navegador não deixou.
 */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    return copiarSelecionando(texto)
  }
}

/** Para navegador antigo ou aberto por dentro de outro aplicativo: copia de um campo selecionado. */
function copiarSelecionando(texto: string): boolean {
  const foco = document.activeElement
  const campo = document.createElement('textarea')
  campo.value = texto
  campo.readOnly = true // não abre o teclado do celular
  campo.className = 'fixed top-0 left-0 text-base opacity-0'
  document.body.append(campo)
  campo.select()
  campo.setSelectionRange(0, texto.length) // no iPhone, só o select() não basta
  let copiou = false
  try {
    copiou = document.execCommand('copy')
  } catch {
    // nem assim: a tela mostra o texto para copiar na mão
  }
  campo.remove()
  if (foco instanceof HTMLElement) foco.focus({ preventScroll: true })
  return copiou
}
