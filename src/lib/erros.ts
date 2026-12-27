/**
 * Transforma erros do Supabase/rede em mensagens claras em português.
 * Use `mensagemErro(e, 'Não consegui salvar o fechamento.')` nas telas.
 */

/** Erro cuja mensagem já está pronta (em português) pra mostrar na tela. */
export class ErroAmigavel extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'ErroAmigavel'
  }
}

interface ErroBanco {
  message?: string
  code?: string
  hint?: string | null
  details?: string | null
  status?: number
}

const MIGRACAO =
  'O banco de dados ainda não foi atualizado para esta versão do sistema. ' +
  'Rode os arquivos de migração da pasta supabase/ no SQL Editor (veja o README).'

/** A mesma mensagem para quem só estava abrindo uma tela (não havia nada para salvar). */
export function mensagemErroAoBuscar(e: unknown, padrao: string): string {
  return mensagemErro(e, padrao).replace('Nada foi salvo — confira a conexão', 'Confira a conexão')
}

/** Ao copiar a mensagem escrita, copia primeiro e salva depois: diz as duas coisas se salvar der errado. */
export function mensagemErroDepoisDeCopiar(e: unknown, padrao: string): string {
  return `A mensagem foi copiada, mas não deu para salvar tudo. ${mensagemErroAoBuscar(e, padrao)}`
}

export function mensagemErro(e: unknown, padrao = 'Algo deu errado. Tente de novo.'): string {
  if (!e) return padrao
  const err = (typeof e === 'object' ? e : {}) as ErroBanco
  const msg = err.message ?? (typeof e === 'string' ? e : '')
  const codigo = err.code ?? ''

  if (e instanceof ErroAmigavel) return e.message

  // Depois de publicar uma versão nova, arquivos da versão antiga (como o gerador de PDF) somem.
  // Antes isso aparecia como "Sem conexão com a internet", o que confundia.
  if (ehArquivoDeVersaoAntiga(msg)) {
    return 'O sistema foi atualizado. Recarregue a página (feche e abra o app) e tente de novo — o que foi preenchido fica guardado.'
  }
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(msg)) {
    return 'Sem conexão com a internet. Nada foi salvo — confira a conexão e tente de novo.'
  }
  if (codigo === '42501' || /permission denied|row-level security|acesso negado/i.test(msg)) {
    return 'Sem permissão para isso. Saia e entre de novo com um usuário autorizado.'
  }
  if (/jwt expired|invalid jwt|refresh token/i.test(msg) || codigo === 'PGRST301' || codigo === 'PGRST303') {
    return 'Sua sessão expirou. Saia e entre de novo.'
  }
  if (['42703', '42P01', '42883', 'PGRST200', 'PGRST202', 'PGRST204', 'PGRST205'].includes(codigo)) {
    return MIGRACAO
  }
  if (codigo === 'PGRST116') return 'Registro não encontrado (pode ter sido excluído).'
  if (codigo === '23505') return 'Já existe um registro igual (por exemplo, na mesma data ou com o mesmo nome).'
  if (codigo === '23514' && /suprimento/i.test(msg)) {
    return 'O suprimento precisa de uma observação (de onde veio o dinheiro). Escreva no campo "Observação do suprimento" e salve de novo.'
  }
  if (codigo === '23514') {
    return 'O banco recusou os valores porque as contas não batem ou há valor inválido. Confira os campos e tente de novo.'
  }
  if (codigo === '22003' || /numeric field overflow|out of range/i.test(msg)) {
    return 'Valor grande demais para guardar. Confira se não digitou zeros a mais.'
  }
  if (codigo === 'P0001' && msg) return msg

  return msg ? `${padrao} (${msg})` : padrao
}

/** Erro de carregar um pedaço do app que não existe mais (versão nova publicada). */
export function ehArquivoDeVersaoAntiga(msg: string): boolean {
  return /dynamically imported module|importing a module script failed|error loading dynamically|chunkloaderror|module script/i.test(msg ?? '')
}

/** Código do erro do banco, se houver. */
export function codigoErro(e: unknown): string | undefined {
  return typeof e === 'object' && e !== null ? ((e as ErroBanco).code ?? undefined) : undefined
}
