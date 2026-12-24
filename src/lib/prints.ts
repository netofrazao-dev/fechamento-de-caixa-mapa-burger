import { ehReferenciaFoto, NOMES_PRINTS } from './mesclagem'

export interface PrintSalvo {
  nome: string
  dataUrl: string
}

interface DoisPrints {
  imagem1: string | null
  imagem2: string | null
}

/** Prints que existem, com o nome de cada um, na ordem do PDF. */
export function listaDePrints(p: DoisPrints | null | undefined, nomes: { imagem1: string; imagem2: string } = NOMES_PRINTS): PrintSalvo[] {
  return (['imagem1', 'imagem2'] as const).flatMap((k) => (p?.[k] ? [{ nome: nomes[k], dataUrl: p[k] }] : []))
}

/** Relatórios antigos têm os prints neles mesmos (agora são colocados no fechamento). */
export const NOMES_ANTIGOS = { imagem1: 'Print 1', imagem2: 'Print 2' }

/** Foto que já está neste aparelho (a que ainda está chegando do outro fica de fora). */
export const fotoPronta = (v: string | null) => (v && !ehReferenciaFoto(v) ? v : null)

export const printsAntigos = (c: DoisPrints): PrintSalvo[] =>
  listaDePrints({ imagem1: fotoPronta(c.imagem1), imagem2: fotoPronta(c.imagem2) }, NOMES_ANTIGOS)
