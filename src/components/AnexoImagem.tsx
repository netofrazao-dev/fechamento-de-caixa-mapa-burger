import type { ChangeEvent } from 'react'
import { Camera, ImagePlus, Images, Loader2, X } from 'lucide-react'
import { ehReferenciaFoto } from '../lib/mesclagem'

interface Props {
  valor: string | null
  label: string
  /** Diminuindo a foto antes de guardar. */
  preparando: boolean
  onEscolher: (arquivo: File) => void
  onTirar: () => void
}

/** Espaço para um print, com o nome em cima: tirar foto, escolher da galeria, ver e tirar. */
export default function AnexoImagem(props: Props) {
  return (
    <div className="space-y-1.5">
      <p className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">{props.label}</p>
      <Quadro {...props} />
    </div>
  )
}

function Quadro({ valor, label, preparando, onEscolher, onTirar }: Props) {
  if (valor) {
    const chegando = ehReferenciaFoto(valor)
    return (
      <div className="relative aspect-square overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
        {chegando ? (
          <p className="flex h-full flex-col items-center justify-center gap-1.5 p-2 text-center text-[13px] text-gray-600 dark:text-gray-300">
            <Loader2 size={18} className="animate-spin" aria-hidden /> Recebendo a foto do outro aparelho...
          </p>
        ) : (
          <img src={valor} alt={label} className="h-full w-full object-cover object-top" />
        )}
        <button
          type="button"
          onClick={onTirar}
          className="absolute top-1.5 right-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white"
          aria-label={`Remover ${label}`}
          title="Tirar"
        >
          <X size={17} />
        </button>
      </div>
    )
  }

  const aoEscolher = (e: ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0]
    if (arquivo) onEscolher(arquivo)
    e.target.value = '' // permite escolher a mesma foto de novo
  }
  const botao =
    'flex min-h-11 cursor-pointer select-none items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-marca-500'

  return (
    <div className="flex aspect-square flex-col justify-center gap-2 rounded-xl border border-dashed border-gray-400 p-2.5 pointer-fine:aspect-auto pointer-fine:py-6 dark:border-gray-600">
      <p className="flex items-center justify-center gap-1.5 text-[13px] text-gray-600 dark:text-gray-300">
        <ImagePlus size={15} aria-hidden /> {preparando ? 'Preparando a foto...' : 'Sem foto'}
      </p>
      {/* No celular, "capture" abre a câmera direto (câmera de trás). No computador não tem câmera: some. */}
      <label className={`${botao} bg-marca-700 text-white hover:bg-marca-800 pointer-fine:hidden dark:hover:bg-marca-600`}>
        <Camera size={16} aria-hidden /> Tirar foto
        <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={preparando} aria-label={`Tirar foto para o ${label}`} onChange={aoEscolher} />
      </label>
      <label className={`${botao} bg-gray-100 text-gray-800 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700`}>
        <Images size={16} aria-hidden /> <span className="pointer-fine:hidden">Da galeria</span>
        <span className="hidden pointer-fine:inline">Escolher imagem</span>
        <input type="file" accept="image/*" className="sr-only" disabled={preparando} aria-label={`Escolher ${label} da galeria`} onChange={aoEscolher} />
      </label>
    </div>
  )
}
