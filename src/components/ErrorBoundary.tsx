import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { ehArquivoDeVersaoAntiga } from '../lib/erros'
import { Pagina, Vazio } from './ui'

interface State {
  erro: Error | null
}

const CHAVE_RECARREGOU = 'mapa-burger-recarregou-apos-atualizacao'

function ehVersaoNova(erro: Error): boolean {
  // Depois de publicar uma versão nova, arquivos antigos deixam de existir.
  return ehArquivoDeVersaoAntiga(erro.message)
}

/** Evita tela branca: se algo quebrar numa tela, mostra um aviso com botão de recarregar. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { erro: null }

  static getDerivedStateFromError(erro: Error): State {
    return { erro }
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    console.error('[tela quebrou]', erro, info.componentStack)
    if (ehVersaoNova(erro)) {
      try {
        // Recarrega sozinho uma vez por atualização (não fica recarregando sem parar se o problema for outro).
        // Antes a marca nunca era apagada: com o app aberto por dias, só a primeira atualização recarregava.
        const ultima = Number(sessionStorage.getItem(CHAVE_RECARREGOU) ?? 0)
        if (!ultima || Date.now() - ultima > 60_000) {
          sessionStorage.setItem(CHAVE_RECARREGOU, String(Date.now()))
          window.location.reload()
        }
      } catch {
        // sem sessionStorage: a pessoa recarrega pelo botão
      }
    }
  }

  render() {
    const { erro } = this.state
    if (!erro) return this.props.children
    const versaoNova = ehVersaoNova(erro)
    return (
      <Pagina>
        <div role="alert">
          <Vazio
            icone={versaoNova ? RefreshCw : TriangleAlert}
            titulo={versaoNova ? 'O sistema foi atualizado' : 'Algo deu errado nesta tela'}
            acao={
              <button type="button" onClick={() => window.location.reload()} className="botao-primario min-h-12 px-6 text-sm">
                Recarregar
              </button>
            }
          >
            {versaoNova ? 'Recarregue para usar a versão nova.' : 'Recarregue a página. Se continuar, avise o responsável.'} O que você estava preenchendo continua
            guardado.
            {!versaoNova && <span className="mt-2 block text-xs break-words">Detalhe: {erro.message}</span>}
          </Vazio>
        </div>
      </Pagina>
    )
  }
}
