import { useState, type ReactNode } from 'react'
import { Image as ImageIcon } from 'lucide-react'
import { NOMES_PRINTS } from '../lib/mesclagem'
import AnexoImagem from './AnexoImagem'
import { CaixaErro } from './Avisos'
import { CabecalhoBloco } from './ui'

interface Props {
  titulo: string
  subtitulo: string
  imagem1: string | null
  imagem2: string | null
  onChange: (m: { imagem1?: string | null; imagem2?: string | null }) => void
  children?: ReactNode
}

/** Os dois prints do dia (monitor LC e resumo Brendi): tirar foto, escolher da galeria, ver e remover. */
export default function BlocoPrints({ titulo, subtitulo, imagem1, imagem2, onChange, children }: Props) {
  const [erro, setErro] = useState<string | null>(null)
  const colocar = (m: { imagem1?: string | null; imagem2?: string | null }) => {
    setErro(null)
    onChange(m)
  }
  return (
    <section className="cartao p-4 space-y-4" aria-label="Prints">
      <CabecalhoBloco icone={ImageIcon} titulo={titulo} subtitulo={subtitulo} />
      <div className="grid grid-cols-2 gap-3">
        <AnexoImagem valor={imagem1} onChange={(v) => colocar({ imagem1: v })} label={NOMES_PRINTS.imagem1} onErro={setErro} />
        <AnexoImagem valor={imagem2} onChange={(v) => colocar({ imagem2: v })} label={NOMES_PRINTS.imagem2} onErro={setErro} />
      </div>
      {erro && <CaixaErro>{erro}</CaixaErro>}
      {children}
    </section>
  )
}
