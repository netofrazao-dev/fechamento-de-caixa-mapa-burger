import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { criarFuncionario, listarFuncionarios } from '../lib/funcionarioService'
import type { Funcionario } from '../types/fechamento'
import { limparNome, normalizarNome } from '../lib/vales'

interface Props {
  value: string[]
  onChange: (value: string[]) => void
  /** Se true, só um funcionário pode ficar selecionado por vez. */
  unico?: boolean
}

const CHIP = 'min-h-10 rounded-full bg-gray-100 px-3.5 text-sm font-semibold text-gray-800 transition-colors hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700'
const CHIP_MARCADO = 'min-h-10 rounded-full bg-marca-700 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-marca-800 dark:hover:bg-marca-600'

export default function SeletorFuncionarios({ value, onChange, unico }: Props) {
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([])
  const [novoNome, setNovoNome] = useState('')
  const [mostrarNovo, setMostrarNovo] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const [adicionando, setAdicionando] = useState(false)
  // Quem está marcado agora: cadastrar alguém demora, e nesse meio tempo dá para marcar outra pessoa (aqui ou no outro aparelho).
  const marcados = useRef(value)
  useEffect(() => {
    marcados.current = value
  })

  // Busca a lista (sem mexer no estado antes da resposta chegar).
  function carregar(): Promise<Funcionario[]> {
    return listarFuncionarios()
      .then((lista) => {
        setFuncionarios(lista)
        setFalhou(false)
        return lista
      })
      .catch(() => {
        setFalhou(true)
        return []
      })
  }

  useEffect(() => {
    carregar()
  }, [])

  // Nomes já selecionados que não estão na lista (ex.: pessoa removida, ou lista que não carregou)
  const extras = value.filter((v) => !funcionarios.some((f) => f.nome === v))

  function toggle(nome: string) {
    if (unico) {
      onChange(value.includes(nome) ? [] : [nome])
      return
    }
    onChange(value.includes(nome) ? value.filter((n) => n !== nome) : [...value, nome])
  }

  async function adicionarNovo() {
    const nome = limparNome(novoNome)
    if (!nome || adicionando) return

    // Já cadastrado com outra grafia ("pamela" x "Pâmela")? Usa o cadastro.
    const cadastro = (lista: Funcionario[]) => lista.find((f) => normalizarNome(f.nome) === normalizarNome(nome))?.nome
    let nomeFinal = cadastro(funcionarios) ?? ''

    if (!nomeFinal) {
      setAdicionando(true)
      try {
        const criado = await criarFuncionario(nome)
        nomeFinal = criado.nome
        setFuncionarios((prev) => [...prev, criado].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))
      } catch {
        // Já existe no banco (a lista ainda não tinha chegado, ou mudou em outro aparelho): usa o cadastro.
        // Se deu erro mesmo, fica o nome digitado; nos vales o banco liga esse nome ao cadastro certo.
        nomeFinal = cadastro(await carregar()) ?? nome
      } finally {
        setAdicionando(false)
      }
    }

    const agora = marcados.current
    const jaSelecionado = agora.some((v) => normalizarNome(v) === normalizarNome(nomeFinal))
    if (unico) onChange([nomeFinal])
    else if (!jaSelecionado) onChange([...agora, nomeFinal])
    setNovoNome('')
    setMostrarNovo(false)
  }

  return (
    <div className="flex flex-wrap gap-2">
      {falhou && (
        <div className="w-full flex items-center justify-between gap-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 px-3 py-2 text-xs text-red-800 dark:text-red-300">
          <span>Não consegui carregar a lista de funcionários. Confira a internet.</span>
          <button type="button" onClick={carregar} className="shrink-0 font-semibold underline">
            Tentar de novo
          </button>
        </div>
      )}
      {extras.map((nome) => (
        <button
          key={`extra-${nome}`}
          type="button"
          aria-pressed
          onClick={() => toggle(nome)}
          className={CHIP_MARCADO}
        >
          {nome}
        </button>
      ))}
      {funcionarios.map((f) => (
        <button
          key={f.id}
          type="button"
          aria-pressed={value.includes(f.nome)}
          onClick={() => toggle(f.nome)}
          className={value.includes(f.nome) ? CHIP_MARCADO : CHIP}
        >
          {f.nome}
        </button>
      ))}

      {!mostrarNovo && (
        <button
          type="button"
          onClick={() => setMostrarNovo(true)}
          className="flex min-h-10 items-center gap-1 rounded-full border border-dashed border-gray-400 px-3.5 text-sm font-semibold text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <Plus size={15} aria-hidden /> Pessoa
        </button>
      )}

      {mostrarNovo && (
        <div className="mt-1 flex w-full gap-2">
          <input
            autoFocus
            type="text"
            maxLength={80}
            placeholder="Nome"
            className="campo"
            value={novoNome}
            onChange={(e) => setNovoNome(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                adicionarNovo()
              }
            }}
          />
          <button
            type="button"
            onClick={adicionarNovo}
            disabled={adicionando}
            className="botao-primario shrink-0 px-4 text-sm"
          >
            {adicionando ? '...' : 'Adicionar'}
          </button>
        </div>
      )}
    </div>
  )
}
