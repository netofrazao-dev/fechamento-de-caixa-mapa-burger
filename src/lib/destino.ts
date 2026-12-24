import { createContext } from 'react'

/** Partes das telas da noite para onde dá para pular ("Preencher", "Arrumar"). Viram o id do bloco na página. */
export type Lugar =
  | 'data'
  | 'quem'
  | 'lc'
  | 'suprimento'
  | 'brendi'
  | 'conferencia'
  | 'vendas'
  | 'prints'
  | 'consumo'
  | 'motoboys'
  | 'cortesia'
  | 'sangrias'
  | 'estoque'
  | 'quem-enviar'
  | 'prints-enviar'

export interface Destino {
  lugar: Lugar
  /** Muda a cada pulo (para abrir e destacar de novo o mesmo lugar). */
  vez: number
}

/** Para onde a pessoa acabou de pular: o bloco abre sozinho e fica destacado por um instante. */
export const DestinoContext = createContext<Destino | null>(null)

export const idDoLugar = (lugar: Lugar) => `lugar-${lugar}`
