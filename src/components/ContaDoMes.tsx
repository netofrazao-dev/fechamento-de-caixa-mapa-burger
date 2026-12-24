import { useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Lock, LockOpen, TriangleAlert } from 'lucide-react'
import { formatarMoeda } from '../lib/calculations'
import { formatarDataHora, formatarDiaMes } from '../lib/datas'
import { mensagemErro } from '../lib/erros'
import { maiuscula } from '../lib/texto'
import { mesDaLoja } from '../lib/turno'
import { nomeMes, somarValores } from '../lib/vales'
import { Aviso, Bloco } from './ui'

/** Peças que os Vales e o Acerto do mês têm iguais: a linha de cada pessoa e a trava do mês. */

export interface Parte {
  nome: 'Vales' | 'Consumo na loja'
  valor: number
}

// Cada parte tem sempre a mesma cor, nas duas telas (par testado para daltonismo, claro e escuro).
const COR: Record<Parte['nome'], string> = {
  Vales: 'bg-[#eb6834] dark:bg-[#d95926]',
  'Consumo na loja': 'bg-[#2a78d6] dark:bg-[#3987e5]',
}

export function LegendaDasPartes() {
  return (
    <p className="flex gap-4 px-4 pt-3 text-xs text-gray-600 dark:text-gray-300">
      {Object.entries(COR).map(([nome, cor]) => (
        <span key={nome} className="flex items-center gap-1.5">
          <span aria-hidden className={`h-2.5 w-2.5 rounded-[3px] ${cor}`} /> {nome}
        </span>
      ))}
    </p>
  )
}

/** Uma pessoa: o nome, o total e a barra do tamanho dele. Um toque abre os lançamentos. */
export function LinhaPessoa({
  nome,
  selo,
  detalhe,
  partes,
  maior,
  children,
}: {
  nome: string
  selo?: ReactNode
  detalhe: string
  partes: Parte[]
  /** Maior total da lista: é a barra cheia. */
  maior: number
  children: ReactNode
}) {
  const total = somarValores(partes.map((p) => p.valor))
  return (
    <details className="group">
      <summary className="linha-toque flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 space-y-1.5">
          <span className="flex items-baseline justify-between gap-3 text-gray-900 dark:text-gray-50">
            <span className="min-w-0 font-semibold">
              {nome} {selo}
            </span>
            <span className="shrink-0 font-bold tabular-nums">{formatarMoeda(total)}</span>
          </span>
          <span aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-r-[4px]" style={{ width: `${Math.max(2, (total / (maior || 1)) * 100)}%` }}>
            {partes.map((p) => p.valor > 0 && <span key={p.nome} className={COR[p.nome]} style={{ flex: p.valor }} />)}
          </span>
          <span className="block text-xs text-gray-600 dark:text-gray-300">{detalhe}</span>
        </span>
        <ChevronDown size={19} className="shrink-0 text-gray-500 transition-transform group-open:rotate-180 dark:text-gray-400" aria-hidden />
      </summary>
      <div className="space-y-3 bg-gray-50/70 px-4 py-3 text-sm dark:bg-gray-950/40">{children}</div>
    </details>
  )
}

/** Um vale ou um consumo: dia, o que foi e o valor. */
export function Lancamento({ data, texto, valor, children }: { data: string; texto?: string; valor: number; children?: ReactNode }) {
  return (
    <div className="flex min-h-10 items-center gap-3">
      <span className="w-11 shrink-0 font-semibold text-gray-900 tabular-nums dark:text-gray-100">{formatarDiaMes(data)}</span>
      <span className="min-w-0 flex-1 text-[13px] leading-snug break-words text-gray-600 dark:text-gray-300">{texto}</span>
      <span className="shrink-0 font-semibold text-gray-900 tabular-nums dark:text-gray-100">{formatarMoeda(valor)}</span>
      {children}
    </div>
  )
}

interface PropsTrava {
  mes: string
  /** "os vales" ou "o acerto". */
  oQue: string
  /** Já está fechado: quando, a frase do que ficou travado e a observação. */
  fechado: { em: string; frase: string; observacao: string | null } | null
  /** Valores que hoje não batem com o que foi fechado (não deveria ter nenhum). */
  divergencias: string[]
  pessoas: { nome: string; total: number }[]
  /** Por que ainda não dá para fechar. */
  impedido?: string | null
  /** Explicação enquanto está aberto. */
  children: ReactNode
  /** Botão discreto (quando o caminho principal é outro). */
  discreto?: boolean
  onFechar: (observacao: string) => Promise<unknown>
  onReabrir: (motivo: string) => Promise<unknown>
  onMudou: () => void
}

/** Fechar trava os valores do mês (depois de descontar no salário); reabrir pede o motivo. */
export function TravaDoMes({ mes, oQue, fechado, divergencias, pessoas, impedido, children, discreto, onFechar, onReabrir, onMudou }: PropsTrava) {
  const [aberto, setAberto] = useState(false)
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const travado = useRef(false)
  const nome = nomeMes(mes).split(' de ')[0]

  function abrir(sim: boolean) {
    setAberto(sim)
    setTexto('')
    setErro(null)
  }
  async function confirmar() {
    if (travado.current) return
    if (fechado && !texto.trim()) {
      setErro(`Escreva o motivo para reabrir ${oQue}.`)
      return
    }
    travado.current = true
    setOcupado(true)
    setErro(null)
    try {
      await (fechado ? onReabrir(texto) : onFechar(texto))
      abrir(false)
      onMudou()
    } catch (e) {
      setErro(mensagemErro(e, fechado ? 'Não consegui reabrir.' : 'Não consegui fechar.'))
    } finally {
      travado.current = false
      setOcupado(false)
    }
  }

  const acao = `${fechado ? 'Reabrir' : 'Fechar'} ${oQue} de ${nome}`
  return (
    <Bloco icone={fechado ? Lock : LockOpen} titulo={fechado ? `${maiuscula(nome)} fechado` : 'Fechar o mês'}>
      {fechado ? (
        <div className="space-y-1 text-sm text-gray-700 dark:text-gray-200">
          <p>
            <strong className="text-gray-900 dark:text-gray-50">Fechado em {formatarDataHora(fechado.em)}.</strong> {fechado.frase}
          </p>
          {fechado.observacao && <p>Observação: {fechado.observacao}</p>}
        </div>
      ) : (
        children
      )}
      {divergencias.length > 0 && (
        <div className="space-y-1 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200">
          <p className="flex items-center gap-1.5 font-semibold">
            <TriangleAlert size={16} className="shrink-0" aria-hidden /> Os valores de hoje não batem com o que foi fechado:
          </p>
          {divergencias.map((d) => (
            <p key={d}>{d}</p>
          ))}
        </div>
      )}
      {!aberto ? (
        <div className="space-y-2">
          <button
            type="button"
            disabled={!fechado && (pessoas.length === 0 || Boolean(impedido))}
            onClick={() => abrir(true)}
            className={
              discreto
                ? '-m-1 rounded-lg p-1 text-sm font-semibold text-gray-600 underline underline-offset-2 disabled:opacity-40 dark:text-gray-300'
                : 'botao-secundario inline-flex min-h-10 items-center gap-1.5 px-4 text-sm'
            }
          >
            {acao}
          </button>
          {!fechado && impedido && <p className="text-sm font-medium text-amber-800 dark:text-amber-300">{impedido}</p>}
        </div>
      ) : (
        <div className="surgir space-y-3 border-t border-gray-200 pt-3 dark:border-gray-800">
          {fechado ? (
            <p className="text-sm text-gray-700 dark:text-gray-200">Reabrir libera corrigir os valores deste mês. Fica registrado no histórico.</p>
          ) : (
            <>
              {mes === mesDaLoja() && (
                <Aviso tom="atencao">
                  {maiuscula(nome)} ainda não terminou. Se fechar agora, só dá para lançar mais vales neste mês depois de reabrir.
                </Aviso>
              )}
              <dl className="space-y-1 text-sm">
                {pessoas.map((p) => (
                  <div key={p.nome} className="flex justify-between gap-3 text-gray-700 dark:text-gray-200">
                    <dt>{p.nome}</dt>
                    <dd className="tabular-nums">{formatarMoeda(p.total)}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-3 border-t border-gray-200 pt-2 font-bold text-gray-900 dark:border-gray-800 dark:text-gray-50">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{formatarMoeda(somarValores(pessoas.map((p) => p.total)))}</dd>
                </div>
              </dl>
            </>
          )}
          <input
            autoFocus={Boolean(fechado)}
            maxLength={300}
            aria-label={fechado ? 'Motivo para reabrir' : 'Observação'}
            placeholder={fechado ? 'Motivo (obrigatório). Ex: faltou lançar um vale' : 'Observação (opcional). Ex: descontado na folha de 05/11'}
            className="campo"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          {erro && (
            <p role="alert" className="text-sm font-semibold text-red-800 dark:text-red-300">
              {erro}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => abrir(false)} className="botao-secundario min-h-11 flex-1 text-sm">
              Cancelar
            </button>
            <button type="button" disabled={ocupado} onClick={confirmar} className="botao-primario min-h-11 flex-1 text-sm">
              {ocupado ? 'Só um instante...' : fechado ? 'Reabrir' : 'Fechar e travar'}
            </button>
          </div>
        </div>
      )}
    </Bloco>
  )
}
