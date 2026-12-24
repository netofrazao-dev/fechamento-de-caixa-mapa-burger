import { useEffect, useState } from 'react'
import { listarQuemFechaCaixa } from '../lib/funcionarioService'

interface Props {
  /** "Quem está fechando o caixa?" */
  titulo: string
  value: string
  onChange: (nome: string) => void
  /** Aviso em vermelho (tentou salvar sem escolher). */
  erro?: string | null
  /** Explicação embaixo dos nomes. */
  nota?: string
}

/** Quem está usando: um toque no nome. Quem não está na lista entra em "Outra pessoa". */
export default function EscolhaResponsavel({ titulo, value, onChange, erro, nota }: Props) {
  // null = carregando; vazio = não deu para carregar (sem internet): dá para escrever o nome.
  const [nomes, setNomes] = useState<string[] | null>(null)
  const [outra, setOutra] = useState(false)

  useEffect(() => {
    let ativo = true
    listarQuemFechaCaixa()
      .then((l) => ativo && setNomes(l))
      .catch(() => ativo && setNomes([]))
    return () => {
      ativo = false
    }
  }, [])

  // Nome já gravado que não está (mais) na lista aparece escrito no campo.
  const escrevendo = outra || (nomes !== null && (nomes.length === 0 || (value !== '' && !nomes.includes(value))))
  const chip = (ativo: boolean) =>
    `rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
      ativo
        ? 'bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 text-white'
        : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200'
    }`

  return (
    <div
      role="group"
      aria-label={titulo}
      className={erro ? 'rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3 space-y-2' : 'space-y-2'}
    >
      <p className="text-[13px] font-medium text-gray-600 dark:text-gray-300">{titulo}</p>
      {nomes === null ? (
        <p className="text-sm text-gray-400 dark:text-gray-500">{value || 'Carregando os nomes...'}</p>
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
          className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm outline-none focus:border-marca-500 dark:focus:border-marca-500"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {erro && (
        <p role="alert" className="text-sm font-semibold text-red-800 dark:text-red-300">
          {erro}
        </p>
      )}
      {nota && <p className="text-[11px] text-gray-500 dark:text-gray-400">{nota}</p>}
    </div>
  )
}
