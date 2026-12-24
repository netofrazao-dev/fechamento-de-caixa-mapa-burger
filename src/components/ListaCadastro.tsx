import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowDownUp, ChevronDown, Plus, type LucideIcon } from 'lucide-react'
import { mensagemErro } from '../lib/erros'
import { useDados } from '../lib/useDados'
import { normalizarNome } from '../lib/vales'
import { CaixaErro } from './Avisos'
import { CabecalhoBloco } from './ui'

export interface ItemCadastro {
  id: string
  nome: string
  ativo: boolean
  /** Só funcionários: o nome aparece em "quem está no caixa". */
  fechaCaixa?: boolean
}

export interface ServicoCadastro<T extends ItemCadastro> {
  listar: () => Promise<T[]>
  criar: (nome: string) => Promise<T>
  atualizar: (id: string, campos: { nome?: string; ativo?: boolean; fechaCaixa?: boolean }) => Promise<T>
  /** A ordem da lista importa (produtos): grava a nova e devolve a lista. Sem isso, é alfabética. */
  ordenar?: (itens: T[]) => Promise<T[]>
}

interface Props<T extends ItemCadastro> {
  id: string
  titulo: string
  icone: LucideIcon
  explicacao: string
  /** Texto do campo de adicionar: "Nome do funcionário". */
  exemplo: string
  servico: ServicoCadastro<T>
}

const limpar = (nome: string) => nome.trim().replace(/\s+/g, ' ')

/** Uma lista do cadastro: tocar num nome abre o que dá para mudar nele. */
export default function ListaCadastro<T extends ItemCadastro>({ id, titulo, icone, explicacao, exemplo, servico }: Props<T>) {
  const { dados: itens, erro: erroAoBuscar, recarregar, trocar } = useDados<T[]>(`cadastro|${id}`, servico.listar, { erro: `Não consegui carregar: ${titulo.toLowerCase()}.` })
  /** O que não deu certo, mostrado onde a pessoa tocou: 'novo', 'ordem' ou o id do item. */
  const [erro, setErro] = useState<{ onde: string; texto: string } | null>(null)
  const erroEm = (onde: string) => erro?.onde === onde && <CaixaErro>{erro.texto}</CaixaErro>
  const [ocupado, setOcupado] = useState(false)
  const [novo, setNovo] = useState('')
  const [aberto, setAberto] = useState<string | null>(null)
  /** Escolhendo a ordem: ids na sequência em que foram tocados. */
  const [ordem, setOrdem] = useState<string[] | null>(null)

  /** Devolve se deu certo. */
  async function executar(onde: string, acao: (lista: T[]) => Promise<T[]>): Promise<boolean> {
    if (ocupado || !itens) return false
    setOcupado(true)
    setErro(null)
    try {
      trocar(await acao(itens))
      return true
    } catch (e) {
      setErro({ onde, texto: mensagemErro(e, 'Não consegui salvar.') })
      recarregar()
      return false
    } finally {
      setOcupado(false)
    }
  }
  const mudar = (item: T, campos: Parameters<ServicoCadastro<T>['atualizar']>[1]) =>
    executar(item.id, async (lista) => {
      const salvo = await servico.atualizar(item.id, campos)
      return lista.map((i) => (i.id === salvo.id ? salvo : i))
    })
  const repetido = (nome: string, menos?: string) => itens?.find((i) => i.id !== menos && normalizarNome(i.nome) === normalizarNome(nome))

  function adicionar(e: FormEvent) {
    e.preventDefault()
    const nome = limpar(novo)
    if (!nome) return
    const igual = repetido(nome)
    if (igual) {
      setErro({
        onde: 'novo',
        texto: igual.ativo ? `"${igual.nome}" já está cadastrado.` : `"${igual.nome}" já existe, mas está desativado. Toque em "Reativar" na lista de desativados.`,
      })
      return
    }
    void executar('novo', async (lista) => {
      const criado = await servico.criar(nome)
      setNovo('')
      const todos = [...lista, criado]
      return servico.ordenar ? todos : todos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    })
  }

  const ativos = itens?.filter((i) => i.ativo) ?? []
  const inativos = itens?.filter((i) => !i.ativo) ?? []

  function salvarOrdem() {
    const { ordenar } = servico
    if (!ordenar || !ordem) return
    const tocados = ordem.flatMap((i) => ativos.find((a) => a.id === i) ?? [])
    void executar('ordem', () => ordenar([...tocados, ...ativos.filter((a) => !ordem.includes(a.id)), ...inativos])).then((ok) => ok && setOrdem(null))
  }

  return (
    // overflow-clip (e não hidden): a barra "Salvar ordem" gruda no fim da tela, e não no fim do cartão.
    <section id={id} aria-label={titulo} className="cartao scroll-mt-20 overflow-clip">
      <div className="p-4">
        <CabecalhoBloco icone={icone} titulo={titulo} subtitulo={explicacao} />
      </div>
      {erroAoBuscar && !erro && (
        <div className="px-4 pb-4">
          <CaixaErro onTentarDeNovo={recarregar}>{erroAoBuscar}</CaixaErro>
        </div>
      )}
      {!itens && !erroAoBuscar && <p className="px-4 pb-4 text-sm text-gray-600 dark:text-gray-300">Carregando...</p>}

      {itens && ordem && (
        <EscolherOrdem itens={ativos} ordem={ordem} onMudar={setOrdem}>
          {erroEm('ordem')}
          <div className="flex gap-2">
            <button type="button" onClick={() => setOrdem(null)} className="botao-secundario min-h-11 flex-1 text-sm">
              Cancelar
            </button>
            <button type="button" disabled={ocupado || ordem.length === 0} onClick={salvarOrdem} className="botao-primario min-h-11 flex-1 text-sm">
              {ocupado ? 'Salvando...' : 'Salvar ordem'}
            </button>
          </div>
        </EscolherOrdem>
      )}
      {itens && !ordem && (
        <>
          {servico.ordenar && ativos.length > 1 && (
            <div className="px-4 pb-3">
              <button type="button" onClick={() => setOrdem([])} className="botao-secundario inline-flex min-h-10 items-center gap-1.5 px-4 text-sm">
                <ArrowDownUp size={16} aria-hidden /> Mudar a ordem
              </button>
            </div>
          )}
          <ul className="divide-y divide-gray-100 border-t border-gray-100 dark:divide-gray-800 dark:border-gray-800">
            {ativos.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-expanded={aberto === item.id}
                  onClick={() => {
                    setErro(null)
                    setAberto(aberto === item.id ? null : item.id)
                  }}
                  className="linha-toque flex min-h-12 w-full items-center gap-2 px-4 py-2 text-left"
                >
                  <span className="min-w-0 flex-1 text-sm font-semibold text-gray-900 dark:text-gray-100">{item.nome}</span>
                  {item.fechaCaixa && (
                    <span className="shrink-0 rounded-full bg-marca-100 px-2.5 py-1 text-xs font-semibold text-marca-900 dark:bg-marca-950/70 dark:text-marca-200">Fecha o caixa</span>
                  )}
                  <ChevronDown size={18} className={`shrink-0 text-gray-500 transition-transform dark:text-gray-400 ${aberto === item.id ? 'rotate-180' : ''}`} aria-hidden />
                </button>
                {aberto === item.id && (
                  <Mudancas
                    item={item}
                    ocupado={ocupado}
                    erro={erroEm(item.id)}
                    onNome={(nome) => {
                      if (repetido(nome, item.id)) setErro({ onde: item.id, texto: `Já existe "${nome}".` })
                      else void mudar(item, { nome }).then((ok) => ok && setAberto(null))
                    }}
                    onMudar={(campos) => void mudar(item, campos)}
                  />
                )}
              </li>
            ))}
            {ativos.length === 0 && <li className="px-4 py-3 text-sm text-gray-600 dark:text-gray-300">Nenhum cadastrado.</li>}
          </ul>
          <form onSubmit={adicionar} className="space-y-3 border-t border-gray-100 p-4 dark:border-gray-800">
            {erroEm('novo')}
            <div className="flex gap-2">
              <input maxLength={80} placeholder={exemplo} aria-label={`Adicionar em ${titulo}`} className="campo" value={novo} onChange={(e) => setNovo(e.target.value)} />
              <button type="submit" disabled={ocupado || !novo.trim()} className="botao-primario flex shrink-0 items-center gap-1 px-4 text-sm">
                <Plus size={16} aria-hidden /> Adicionar
              </button>
            </div>
          </form>
          {inativos.length > 0 && (
            <details className="group border-t border-gray-100 dark:border-gray-800">
              <summary className="linha-toque flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold text-gray-700 dark:text-gray-200 [&::-webkit-details-marker]:hidden">
                Desativados ({inativos.length})
                <ChevronDown size={18} className="text-gray-500 transition-transform group-open:rotate-180 dark:text-gray-400" aria-hidden />
              </summary>
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {inativos.map((item) => (
                  <li key={item.id} className="space-y-2 px-4 py-1.5 text-sm text-gray-600 dark:text-gray-300">
                    <div className="flex items-center gap-3">
                      <span className="min-w-0 flex-1">{item.nome}</span>
                      <button type="button" disabled={ocupado} onClick={() => void mudar(item, { ativo: true })} className="botao-secundario min-h-9 px-3 text-[13px]">
                        Reativar
                      </button>
                    </div>
                    {erroEm(item.id)}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  )
}

/** O que dá para mudar num item: o nome, se fecha o caixa (funcionário) e desativar. */
function Mudancas({
  item,
  ocupado,
  erro,
  onNome,
  onMudar,
}: {
  item: ItemCadastro
  ocupado: boolean
  erro: ReactNode
  onNome: (nome: string) => void
  onMudar: (campos: { ativo?: boolean; fechaCaixa?: boolean }) => void
}) {
  const [nome, setNome] = useState(item.nome)
  const mudou = Boolean(limpar(nome)) && limpar(nome) !== item.nome
  return (
    <div className="surgir space-y-4 bg-gray-50/70 px-4 py-4 dark:bg-gray-950/40">
      <form
        className="space-y-1"
        onSubmit={(e) => {
          e.preventDefault()
          if (mudou) onNome(limpar(nome))
        }}
      >
        <label htmlFor={`nome-${item.id}`} className="text-[13px] font-medium text-gray-600 dark:text-gray-300">
          Nome
        </label>
        <div className="flex gap-2">
          <input id={`nome-${item.id}`} maxLength={80} className="campo" value={nome} onChange={(e) => setNome(e.target.value)} />
          <button type="submit" disabled={ocupado || !mudou} className="botao-primario shrink-0 px-4 text-sm">
            Salvar
          </button>
        </div>
      </form>
      {erro}
      {item.fechaCaixa !== undefined && (
        <label className="flex cursor-pointer items-start gap-3 text-sm text-gray-900 dark:text-gray-100">
          <input
            type="checkbox"
            role="switch"
            disabled={ocupado}
            checked={item.fechaCaixa}
            onChange={(e) => onMudar({ fechaCaixa: e.target.checked })}
            className="mt-0.5 h-5 w-5 shrink-0 accent-marca-700"
            aria-label={`${item.nome} fecha o caixa`}
          />
          <span>
            <span className="font-semibold">Fecha o caixa</span>
            <span className="block text-[13px] text-gray-600 dark:text-gray-300">O nome aparece para escolher em “Quem está fechando o caixa?”.</span>
          </span>
        </label>
      )}
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-gray-600 dark:text-gray-300">Desativar tira das listas. O que já foi lançado continua guardado.</p>
        <button type="button" disabled={ocupado} onClick={() => onMudar({ ativo: false })} className="min-h-10 shrink-0 rounded-xl bg-white px-4 text-sm font-semibold text-red-800 shadow-sm hover:bg-red-50 disabled:opacity-50 dark:bg-gray-900 dark:text-red-300 dark:hover:bg-red-950/40">
          Desativar
        </button>
      </div>
    </div>
  )
}

/** Escolher a ordem tocando: o primeiro toque vira o 1, o segundo o 2... (tocar de novo tira). */
function EscolherOrdem({ itens, ordem, onMudar, children }: { itens: ItemCadastro[]; ordem: string[]; onMudar: (ordem: string[]) => void; children: ReactNode }) {
  const inteira = useRef<HTMLDivElement>(null)
  // No celular o botão costuma estar no fim da tela: traz a explicação e a lista para a vista.
  // (Entre chaves: nos navegadores novos a rolagem devolve uma promessa, e o React só aceita função.)
  useEffect(() => {
    inteira.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [])
  return (
    <div ref={inteira} className="scroll-mt-4 scroll-mb-20 border-t border-gray-100 lg:scroll-mb-4 dark:border-gray-800">
      <p className="bg-marca-50 px-4 py-3 text-sm text-marca-950 dark:bg-marca-950/40 dark:text-marca-100">
        <strong>Toque nos produtos na ordem em que você conta.</strong> Os que não tocar ficam depois, como estão hoje.
      </p>
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {itens.map((item) => {
          const lugar = ordem.indexOf(item.id)
          const tocado = lugar >= 0
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={tocado}
                onClick={() => onMudar(tocado ? ordem.filter((i) => i !== item.id) : [...ordem, item.id])}
                className="linha-toque flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-sm font-semibold text-gray-900 dark:text-gray-100"
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    tocado ? 'bg-marca-700 text-white' : 'border-2 border-dashed border-gray-300 dark:border-gray-600'
                  }`}
                >
                  {tocado && lugar + 1}
                </span>
                {item.nome}
              </button>
            </li>
          )
        })}
      </ul>
      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] space-y-2 border-t border-gray-200 bg-white p-3 lg:bottom-0 dark:border-gray-800 dark:bg-gray-900">{children}</div>
    </div>
  )
}
