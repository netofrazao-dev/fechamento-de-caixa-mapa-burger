import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ehArquivoDeVersaoAntiga } from '../lib/erros'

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
      <div className="max-w-2xl mx-auto p-4">
        <div role="alert" className="rounded-2xl bg-white dark:bg-gray-900 shadow-sm p-5 space-y-3">
          <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">
            {versaoNova ? 'O sistema foi atualizado' : 'Algo deu errado nesta tela'}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {versaoNova
              ? 'Recarregue para usar a versão nova. O que você estava preenchendo fica salvo no rascunho.'
              : 'Recarregue a página. O que você estava preenchendo fica salvo no rascunho. Se continuar, avise o responsável.'}
          </p>
          {!versaoNova && <p className="text-xs text-gray-400 break-words">Detalhe: {erro.message}</p>}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            Recarregar
          </button>
        </div>
      </div>
    )
  }
}
