import { ErroAmigavel } from './erros'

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

/** Foto ou print escolhido, tirado ou colado: já no tamanho certo para guardar. O erro diz o que fazer. */
export async function prepararImagem(arquivo: File): Promise<string> {
  if (!arquivo.type.startsWith('image/')) throw new ErroAmigavel('Escolha um arquivo de imagem (foto ou print).')
  let imagem: string
  try {
    const original = await lerComoBase64(arquivo)
    imagem = await comprimirImagem(original)
    if (imagem.length > LIMITE_IMAGEM) imagem = await comprimirImagem(original, 1000, 0.7)
  } catch {
    throw new ErroAmigavel('Não consegui abrir essa imagem. Tente outro formato (JPG ou PNG) ou tire um print da tela.')
  }
  if (imagem.length > LIMITE_IMAGEM) throw new ErroAmigavel('Imagem grande demais mesmo depois de comprimir. Tire um print menor.')
  return imagem
}
