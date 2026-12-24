import { useState, type ChangeEvent } from 'react'
import { Camera, ImagePlus, Images, Loader2, X } from 'lucide-react'
import { ehReferenciaFoto } from '../lib/mesclagem'

function lerComoBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

/** Redimensiona/comprime a imagem (canvas) antes de guardar, pra não pesar no banco. */
function comprimirImagem(dataUrl: string, larguraMaxima = 1400, qualidade = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      // Limita a largura e também a altura (foto de celular em pé é bem alta).
      const alturaMaxima = Math.round(larguraMaxima * 1.45)
      const escala = Math.min(larguraMaxima / img.naturalWidth, alturaMaxima / img.naturalHeight, 1)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.naturalWidth * escala)
      canvas.height = Math.round(img.naturalHeight * escala)
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(dataUrl)
        return
      }
      // JPEG não tem transparência: sem fundo branco, partes transparentes do print ficariam pretas.
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', qualidade))
    }
    img.onerror = reject
    img.src = dataUrl
  })
}

const LIMITE_IMAGEM = 3_500_000 // caracteres do base64 (~2,6 MB)

interface Props {
  valor: string | null
  onChange: (dataUrl: string | null) => void
  label: string
  onErro: (mensagem: string) => void
}

/** Espaço para um print, com o nome em cima: tirar foto, escolher da galeria, ver e remover. */
export default function AnexoImagem(props: Props) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">{props.label}</p>
      <Quadro {...props} />
    </div>
  )
}

function Quadro({ valor, onChange, label, onErro }: Props) {
  const [carregando, setCarregando] = useState(false)

  async function selecionar(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      onErro('Escolha um arquivo de imagem (foto ou print).')
      return
    }
    setCarregando(true)
    try {
      const dataUrl = await lerComoBase64(file)
      let comprimida = await comprimirImagem(dataUrl)
      if (comprimida.length > LIMITE_IMAGEM) comprimida = await comprimirImagem(dataUrl, 1000, 0.7)
      if (comprimida.length > LIMITE_IMAGEM) {
        onErro('Imagem grande demais mesmo depois de comprimir. Tire um print menor.')
        return
      }
      onChange(comprimida)
    } catch {
      onErro('Não consegui abrir essa imagem. Tente outro formato (JPG ou PNG) ou tire um print da tela.')
    } finally {
      setCarregando(false)
    }
  }

  if (valor && ehReferenciaFoto(valor)) {
    return (
      <div className="relative flex flex-col items-center justify-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 aspect-square p-2 text-center text-xs text-gray-500 dark:text-gray-400">
        <Loader2 size={18} className="animate-spin" />
        Recebendo a foto do outro aparelho...
        <button
          type="button"
          onClick={() => onChange(null)}
          className="absolute top-1.5 right-1.5 rounded-full bg-black/70 p-1.5 text-white"
          aria-label={`Remover ${label}`}
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  if (valor) {
    return (
      <div className="relative rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 aspect-square">
        <img src={valor} alt={label} className="w-full h-full object-cover" />
        <button
          type="button"
          onClick={() => onChange(null)}
          className="absolute top-1.5 right-1.5 rounded-full bg-black/70 p-1.5 text-white"
          aria-label={`Remover ${label}`}
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  const aoEscolher = (e: ChangeEvent<HTMLInputElement>) => {
    selecionar(e.target.files?.[0])
    e.target.value = '' // permite escolher a mesma foto de novo
  }
  const botao =
    'flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold cursor-pointer select-none has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gray-400'

  return (
    <div className="flex flex-col justify-center gap-2 aspect-square rounded-lg border border-dashed border-gray-300 dark:border-gray-700 p-2.5">
      <p className="flex items-center justify-center gap-1 text-xs text-gray-400 dark:text-gray-500">
        <ImagePlus size={14} /> {carregando ? 'Preparando a foto...' : 'Sem foto'}
      </p>
      {/* No celular, "capture" abre a câmera direto (câmera de trás). */}
      <label className={`${botao} bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 text-white`}>
        <Camera size={15} /> Tirar foto
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={carregando}
          aria-label={`Tirar foto para o ${label}`}
          onChange={aoEscolher}
        />
      </label>
      <label className={`${botao} bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300`}>
        <Images size={15} /> Da galeria
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={carregando}
          aria-label={`Escolher ${label} da galeria`}
          onChange={aoEscolher}
        />
      </label>
    </div>
  )
}
