import { useId, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { arredondarCentavos, lerMoeda, sanitizarDigitacao, textoFormatado, textoParaEdicao } from '../lib/moeda'

interface Props {
  label?: string
  value: number
  onChange: (value: number) => void
  helper?: string
  disabled?: boolean
  /** Mostra o botão de soma rápida (digitar comprovante a comprovante). Padrão: true. */
  somavel?: boolean
  /** Versão menor, sem rótulo visível (usada dentro de listas). */
  compacto?: boolean
  /** Nome lido por leitores de tela quando não há rótulo visível. */
  ariaLabel?: string
  placeholder?: string
}

/**
 * Campo de dinheiro no padrão brasileiro: aceita vírgula ou ponto,
 * mostra "1.234,56" quando não está editando, nunca aceita negativo
 * nem mais de 2 casas decimais. Campo vazio = R$ 0,00.
 */
export default function CampoMoeda({
  label,
  value,
  onChange,
  helper,
  disabled,
  somavel = true,
  compacto,
  ariaLabel,
  placeholder = '0,00',
}: Props) {
  const id = useId()
  const [editando, setEditando] = useState<string | null>(null)
  const [somando, setSomando] = useState(false)
  const [somaRapida, setSomaRapida] = useState('')
  /** Comprovantes somados desde que abriu a soma (dá para desfazer o último). */
  const [parcelas, setParcelas] = useState<number[]>([])

  const texto = editando ?? textoFormatado(value)

  /**
   * Ao entrar no campo, o texto todo fica selecionado (o que for digitado entra no lugar dele). É no
   * próximo quadro, porque o clique ainda põe o cursor onde tocou. Num aparelho lento a primeira tecla
   * pode vir antes: aí seleciona nela, e não depois (apagaria o começo do número).
   */
  const porSelecionar = useRef(false)
  function selecionar(campo: HTMLInputElement) {
    // select() também puxa o foco: sem conferir, dois campos tocados em seguida ficavam "roubando"
    // o foco um do outro (e o que foi digitado se perdia).
    if (porSelecionar.current && document.activeElement === campo) campo.select()
    porSelecionar.current = false
  }

  function digitar(bruto: string) {
    porSelecionar.current = false
    const limpo = sanitizarDigitacao(bruto)
    setEditando(limpo)
    const n = lerMoeda(limpo)
    if (n !== null) onChange(n)
  }

  function adicionar() {
    const parcela = lerMoeda(somaRapida)
    if (parcela) {
      onChange(arredondarCentavos((Number.isFinite(value) ? value : 0) + parcela))
      setParcelas((p) => [...p, parcela])
    }
    setSomaRapida('')
  }
  const ultima = parcelas.at(-1)
  /** Só se o campo ainda tem o que foi somado (a pessoa pode ter escrito outro valor por cima). */
  const podeDesfazer = ultima !== undefined && value >= ultima
  function desfazer() {
    if (!podeDesfazer) return
    onChange(arredondarCentavos(value - ultima))
    setParcelas((p) => p.slice(0, -1))
  }

  const mostrarSoma = somavel && !disabled && !compacto
  const altura = compacto ? 'py-2' : 'py-2.5'

  return (
    <div className="flex flex-col gap-1 min-w-0">
      {label && !compacto && (
        <label htmlFor={id} className="text-[13px] font-medium text-gray-600 dark:text-gray-300">
          {label}
        </label>
      )}
      <div className="flex items-stretch rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 focus-within:border-marca-500 dark:focus-within:border-marca-500 focus-within:ring-2 focus-within:ring-marca-500/20 transition">
        <span className="pl-2.5 flex max-[340px]:hidden items-center text-gray-500 dark:text-gray-400 text-sm select-none">R$</span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="next"
          aria-label={compacto || !label ? (ariaLabel ?? label) : undefined}
          disabled={disabled}
          placeholder={placeholder}
          className={`campo-dinheiro w-full min-w-0 px-2 ${altura} text-sm text-right tabular-nums outline-none bg-transparent placeholder:text-gray-300 dark:placeholder:text-gray-600 disabled:text-gray-400`}
          value={texto}
          onFocus={(e) => {
            const campo = e.currentTarget
            setEditando(textoParaEdicao(value))
            porSelecionar.current = true
            requestAnimationFrame(() => selecionar(campo))
          }}
          onKeyDown={(e) => selecionar(e.currentTarget)}
          onBlur={() => setEditando(null)}
          onChange={(e) => digitar(e.target.value)}
        />
        {mostrarSoma && (
          <button
            type="button"
            onClick={() => {
              setSomando((s) => !s)
              setParcelas([])
            }}
            title="Somar comprovantes um a um"
            aria-label={`Somar comprovantes em ${label ?? 'valor'}`}
            aria-pressed={somando}
            className={`flex w-9 shrink-0 items-center justify-center rounded-r-lg border-l transition-colors ${
              somando
                ? 'bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 text-white border-marca-700 dark:border-marca-700'
                : 'border-gray-200 text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800'
            }`}
          >
            <Plus size={16} />
          </button>
        )}
      </div>

      {somando && (
        <div className="surgir space-y-1.5 rounded-lg bg-gray-100 p-1.5 dark:bg-gray-800">
          <input
            autoFocus
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            placeholder="Comprovante"
            aria-label="Valor do comprovante a somar"
            className="campo px-2.5! py-2! text-right tabular-nums"
            value={somaRapida}
            onChange={(e) => setSomaRapida(sanitizarDigitacao(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                adicionar()
              }
              if (e.key === 'Escape') {
                setSomando(false)
                setSomaRapida('')
              }
            }}
          />
          <button type="button" onClick={adicionar} className="botao-primario min-h-9 w-full text-[13px]">
            Somar
          </button>
          {podeDesfazer && (
            <button type="button" onClick={desfazer} className="min-h-8 w-full text-xs font-semibold text-gray-700 underline underline-offset-2 dark:text-gray-200">
              Desfazer {textoFormatado(ultima)}
            </button>
          )}
        </div>
      )}

      {helper && <span className="text-xs text-gray-600 dark:text-gray-300">{helper}</span>}
    </div>
  )
}
