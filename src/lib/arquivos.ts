/** Baixa um arquivo gerado no próprio aparelho (sem passar por servidor). */
export function baixarArquivo(conteudo: BlobPart | Blob, nome: string, tipo: string): void {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** true se o aparelho consegue mandar arquivos pelo "Compartilhar" (WhatsApp etc.). */
export function podeCompartilharArquivos(): boolean {
  try {
    const teste = new File(['x'], 'teste.pdf', { type: 'application/pdf' })
    return typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [teste] })
  } catch {
    return false
  }
}

export type ResultadoEntrega = 'compartilhado' | 'baixado' | 'cancelado'

const mimeDe = (blob: Blob) => blob.type || 'application/pdf'

/**
 * Abre o "Compartilhar" do celular com o arquivo (WhatsApp, e-mail...).
 * - sem-toque: o navegador só abre logo depois de um toque, e já passou tempo demais (internet
 *   lenta para salvar): peça mais um toque e chame de novo com o mesmo arquivo.
 * - sem-suporte: este aparelho não compartilha arquivos (computador): baixe.
 */
export async function compartilharArquivo(
  blob: Blob,
  nome: string,
  titulo: string,
): Promise<'compartilhado' | 'cancelado' | 'sem-toque' | 'sem-suporte'> {
  if (!podeCompartilharArquivos()) return 'sem-suporte'
  try {
    await navigator.share({ files: [new File([blob], nome, { type: mimeDe(blob) })], title: titulo })
    return 'compartilhado'
  } catch (e) {
    const motivo = e instanceof DOMException ? e.name : ''
    if (motivo === 'AbortError') return 'cancelado'
    return motivo === 'NotAllowedError' || motivo === 'InvalidStateError' ? 'sem-toque' : 'sem-suporte'
  }
}

/** Título que aparece no "Compartilhar": o nome do arquivo sem o ".pdf". */
export const tituloDoArquivo = (nome: string) => nome.replace(/\.pdf$/, '').replace(/_/g, ' ')

/**
 * Compartilha pelo celular; se o aparelho não suportar, ou o navegador recusar, baixa o arquivo.
 */
export async function compartilharOuBaixar(blob: Blob, nome: string, titulo: string): Promise<ResultadoEntrega> {
  const r = await compartilharArquivo(blob, nome, titulo)
  if (r === 'compartilhado' || r === 'cancelado') return r
  baixarArquivo(blob, nome, mimeDe(blob))
  return 'baixado'
}
