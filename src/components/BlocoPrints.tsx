import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Image as ImageIcon } from 'lucide-react'
import { mensagemErro } from '../lib/erros'
import { prepararImagem } from '../lib/imagem'
import { NOMES_PRINTS } from '../lib/mesclagem'
import AnexoImagem from './AnexoImagem'
import { CaixaErro } from './Avisos'
import { CabecalhoBloco } from './ui'

type Qual = 'imagem1' | 'imagem2'

interface Props {
  titulo: string
  subtitulo: string
  imagem1: string | null
  imagem2: string | null
  onChange: (m: { imagem1?: string | null; imagem2?: string | null }) => void
  children?: ReactNode
}

/**
 * Os dois prints do dia (monitor LC e resumo Brendi): tirar foto, escolher da galeria, ver e tirar.
 * No computador também dá para colar (Ctrl+V): vai para o primeiro que estiver sem foto.
 */
export default function BlocoPrints({ titulo, subtitulo, imagem1, imagem2, onChange, children }: Props) {
  const [erro, setErro] = useState<string | null>(null)
  const [preparando, setPreparando] = useState<Qual | null>(null)
  const bloco = useRef<HTMLElement>(null)

  const colocar = useCallback(
    async (qual: Qual, arquivo: File) => {
      setErro(null)
      setPreparando(qual)
      try {
        onChange({ [qual]: await prepararImagem(arquivo) })
      } catch (e) {
        setErro(mensagemErro(e, 'Não consegui abrir essa imagem.'))
      } finally {
        setPreparando(null)
      }
    },
    [onChange],
  )

  useEffect(() => {
    const colar = (e: ClipboardEvent) => {
      const copiado = e.clipboardData
      const imagem = [...(copiado?.files ?? [])].find((f) => f.type.startsWith('image/'))
      // O que se copia de uma planilha traz texto e também uma imagem: dentro de um campo, vale o texto.
      const textoNoCampo = copiado?.types.includes('text/plain') && e.target instanceof Element && e.target.closest('input, textarea')
      // Os prints aparecem em duas abas da noite: só vale o bloco que está na tela.
      if (!imagem || textoNoCampo || !bloco.current?.offsetParent) return
      e.preventDefault()
      bloco.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      if (imagem1 && imagem2) setErro('Os dois prints já estão aí. Para trocar, tire um deles antes de colar.')
      else void colocar(imagem1 ? 'imagem2' : 'imagem1', imagem)
    }
    document.addEventListener('paste', colar)
    return () => document.removeEventListener('paste', colar)
  }, [imagem1, imagem2, colocar])

  return (
    <section ref={bloco} className="cartao space-y-4 p-4" aria-label="Prints">
      <CabecalhoBloco icone={ImageIcon} titulo={titulo} subtitulo={subtitulo} />
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            ['imagem1', imagem1],
            ['imagem2', imagem2],
          ] as const
        ).map(([qual, valor]) => (
          <AnexoImagem
            key={qual}
            valor={valor}
            label={NOMES_PRINTS[qual]}
            preparando={preparando === qual}
            onEscolher={(arquivo) => void colocar(qual, arquivo)}
            onTirar={() => {
              setErro(null)
              onChange({ [qual]: null })
            }}
          />
        ))}
      </div>
      {!(imagem1 && imagem2) && (
        <p className="hidden text-[13px] text-gray-600 pointer-fine:block dark:text-gray-300">
          Também dá para copiar a tela (tecla Print Screen) e apertar{' '}
          <kbd className="rounded bg-gray-100 px-1.5 py-0.5 font-sans font-semibold whitespace-nowrap dark:bg-gray-800">Ctrl + V</kbd> aqui.
        </p>
      )}
      {erro && <CaixaErro>{erro}</CaixaErro>}
      {children}
    </section>
  )
}
