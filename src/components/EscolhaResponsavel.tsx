import { useEffect, useState } from 'react'
import { UserRound } from 'lucide-react'
import { listarQuemFechaCaixa } from '../lib/funcionarioService'
import { lembrado, lembrar } from '../lib/memoria'

interface Props {
  /** "Quem está fechando o caixa?" */
  titulo: string
  value: string
  onChange: (nome: string) => void
  /** Aviso em vermelho (tentou salvar sem escolher). */
  erro?: string | null
  /** Explicação embaixo dos nomes. */
  nota?: string
  /** Já mostra todos os nomes, mesmo com um escolhido (a pessoa acabou de pedir para trocar). */
  aberto?: boolean
}

const LEMBRADOS = 'quem-fecha-caixa'

/**
 * Quem está usando: um toque no nome. Quem não está na lista entra em "Outra pessoa".
 * Se o nome já estava escolhido ao abrir a tela, fica só ele, com "Trocar" do lado.
 */
export default function EscolhaResponsavel({ titulo, value, onChange, erro, nota, aberto = false }: Props) {
  // null = carregando; vazio = não deu para carregar (sem internet): dá para escrever o nome.
  const [nomes, setNomes] = useState(() => lembrado<string[]>(LEMBRADOS))
  const [outra, setOutra] = useState(false)
  const [recolhido, setRecolhido] = useState(!aberto && value.trim() !== '')

  useEffect(() => {
    let ativo = true
    listarQuemFechaCaixa()
      .then((l) => {
        lembrar(LEMBRADOS, l)
        if (ativo) setNomes(l)
      })
      .catch(() => ativo && setNomes((atual) => atual ?? []))
    return () => {
      ativo = false
    }
  }, [])

  if (recolhido && value.trim()) {
    return (
      <div role="group" aria-label={titulo} className="flex items-center gap-3">
        <UserRound size={18} className="shrink-0 text-gray-500 dark:text-gray-400" aria-hidden />
        <p className="min-w-0 flex-1 text-sm text-gray-600 dark:text-gray-300">
          {titulo} <strong className="font-bold whitespace-nowrap text-gray-900 dark:text-gray-50">{value}</strong>
        </p>
        <button type="button" onClick={() => setRecolhido(false)} className="botao-secundario min-h-9 shrink-0 px-3 text-[13px]">
          Trocar
        </button>
      </div>
    )
  }

  // Nome já gravado que não está (mais) na lista aparece escrito no campo.
  const escrevendo = outra || (nomes !== null && (nomes.length === 0 || (value !== '' && !nomes.includes(value))))
  const chip = (ativo: boolean) =>
    `min-h-11 rounded-full px-4 text-sm font-semibold transition-colors ${
      ativo
        ? 'bg-marca-700 text-white hover:bg-marca-800 dark:hover:bg-marca-600'
        : 'bg-gray-100 text-gray-800 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700'
    }`

  return (
    <div
      role="group"
      aria-label={titulo}
      className={erro ? 'space-y-2.5 rounded-xl border border-red-300 bg-red-50 p-3 dark:border-red-800 dark:bg-red-950/40' : 'space-y-2.5'}
    >
      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{titulo}</p>
      {nomes === null ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">{value || 'Carregando os nomes...'}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {nomes.map((nome) => {
            const ativo = !escrevendo && value === nome
            return (
              <button
                key={nome}
                type="button"
                aria-pressed={ativo}
                onClick={() => {
                  setOutra(false)
                  onChange(nome)
                }}
                className={chip(ativo)}
              >
                {nome}
              </button>
            )
          })}
          {nomes.length > 0 && (
            <button
              type="button"
              aria-pressed={escrevendo}
              onClick={() => {
                if (escrevendo) return
                setOutra(true)
                onChange('')
              }}
              className={chip(escrevendo)}
            >
              Outra pessoa
            </button>
          )}
        </div>
      )}
      {escrevendo && (
        <input
          type="text"
          maxLength={80}
          placeholder="Escreva o nome"
          aria-label={`${titulo} Escreva o nome`}
          autoComplete="off"
          className="campo"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {erro && (
        <p role="alert" className="text-sm font-semibold text-red-800 dark:text-red-300">
          {erro}
        </p>
      )}
      {nota && <p className="text-xs text-gray-600 dark:text-gray-300">{nota}</p>}
    </div>
  )
}
