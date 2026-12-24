import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Trash2 } from 'lucide-react'
import type { Turno, Vale } from '../types/fechamento'
import { formatarMoeda } from '../lib/calculations'
import { criarVale, mensagemDeErro } from '../lib/valeService'
import { avisosVale, dataValida, somarValores } from '../lib/vales'
import { formatarDataBr } from '../lib/datas'
import { diaDoTurno } from '../lib/turno'
import { useAuth } from '../lib/auth'
import { CaixaErro } from './Avisos'
import CampoMoeda from './CampoMoeda'
import ExcluirVale from './ExcluirVale'
import SeletorFuncionarios from './SeletorFuncionarios'
import { BotaoAdicionar } from './ui'

interface Props {
  /** Dia do relatório: é a data do vale. */
  data: string
  /** Turno do relatório: o vale sai do caixa deste turno. */
  turno: Turno
  /** Vales já lançados nesse dia (null = carregando). */
  vales: Vale[] | null
  erroCarregar?: string | null
  /** Chamado depois de lançar ou excluir (a tela atualiza na hora e confere de novo com o banco). */
  onMudou: (mudanca: { lancado?: Vale; excluidoId?: string }) => void
  /** Avisa que tem um vale começado e ainda não lançado (para lembrar antes de enviar). */
  onPelaMetade?: (sim: boolean) => void
}

/**
 * Vales dentro das sangrias do relatório. O vale é tirado do dinheiro do caixa
 * (conta como sangria do dia) e é lançado na hora na tabela de vales, então já
 * aparece na tela Vales e no acerto do mês da pessoa — sem lançar duas vezes.
 */
export default function ValesNaSangria({ data, turno, vales, erroCarregar, onMudou, onPelaMetade }: Props) {
  // A tela de vales é só do dono.
  const { papel } = useAuth()
  const [abrindo, setAbrindo] = useState(false)
  const [funcionario, setFuncionario] = useState<string[]>([])
  const [valor, setValor] = useState(0)
  const [observacao, setObservacao] = useState('')
  const [avisos, setAvisos] = useState<string[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [excluindo, setExcluindo] = useState<string | null>(null)
  // Trava contra toque duplo (o estado do React só atualiza no próximo render).
  const travado = useRef(false)

  const pelaMetade = abrindo && (funcionario.length > 0 || valor > 0)
  useEffect(() => {
    if (!pelaMetade) return
    onPelaMetade?.(true)
    return () => onPelaMetade?.(false)
  }, [pelaMetade, onPelaMetade])

  const lista = vales ?? []
  const total = somarValores(lista.map((v) => v.valor))
  const mes = data.slice(0, 7)

  function limparForm() {
    setFuncionario([])
    setValor(0)
    setObservacao('')
    setAvisos(null)
  }

  async function lancar(confirmado = false) {
    if (ocupado || travado.current) return
    setErro(null)
    setOk(null)
    const input = { funcionario: funcionario[0] ?? '', data, valor, observacao }
    if (!confirmado) {
      const a = avisosVale(input, { hoje: diaDoTurno(turno), existentes: lista })
      if (a.length > 0) {
        setAvisos(a)
        return
      }
    }
    travado.current = true
    setOcupado(true)
    try {
      const v = await criarVale({ ...input, turno })
      setOk(`Vale de ${v.funcionario} (${formatarMoeda(v.valor)}) lançado. Já entrou nas sangrias e nos vales de ${v.funcionario}.`)
      limparForm()
      setAbrindo(false)
      onMudou({ lancado: v })
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não consegui lançar o vale.'))
      setAvisos(null)
    } finally {
      travado.current = false
      setOcupado(false)
    }
  }

  return (
    <div className="space-y-2">
      {erroCarregar && <p className="text-sm text-red-700 dark:text-red-400">{erroCarregar}</p>}
      {vales === null && !erroCarregar && <p className="text-sm text-gray-600 dark:text-gray-300">Carregando os vales do dia...</p>}

      {lista.length > 0 && (
        <ul className="divide-y divide-gray-200 dark:divide-gray-700" aria-label="Vales do dia">
          {lista.map((v) => (
            <li key={v.id} className="py-1.5 space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="flex-1 min-w-0 text-sm text-gray-800 dark:text-gray-200">
                  {v.funcionario}
                  {v.observacao && <span className="block truncate text-xs text-gray-600 dark:text-gray-300">{v.observacao}</span>}
                </span>
                <span className="text-sm tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(v.valor)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setOk(null)
                    setErro(null)
                    setExcluindo(excluindo === v.id ? null : v.id)
                  }}
                  aria-expanded={excluindo === v.id}
                  className="-my-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:text-red-700 dark:text-gray-400 dark:hover:text-red-400"
                  aria-label={`Excluir vale de ${v.funcionario}`}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              {excluindo === v.id && (
                <ExcluirVale
                  vale={v}
                  onCancelar={() => setExcluindo(null)}
                  onExcluido={(excluido) => {
                    setOk(`Vale de ${excluido.funcionario} excluído (fica no histórico dos vales).`)
                    setExcluindo(null)
                    onMudou({ excluidoId: excluido.id })
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {ok && (
        <p role="status" className="flex items-start gap-1.5 text-[13px] font-medium text-green-800 dark:text-green-300">
          <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden /> {ok}
        </p>
      )}
      {erro && <CaixaErro>{erro}</CaixaErro>}

      {abrindo ? (
        <div className="surgir space-y-3.5 rounded-xl bg-white p-3 shadow-sm dark:bg-gray-900">
          <div className="space-y-2" role="group" aria-label="Para quem é o vale?">
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Para quem é o vale?</p>
            <SeletorFuncionarios
              value={funcionario}
              onChange={(v) => {
                setFuncionario(v)
                setAvisos(null)
              }}
              unico
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <CampoMoeda
              label="Valor do vale"
              value={valor}
              onChange={(v) => {
                setValor(v)
                setAvisos(null)
              }}
              somavel={false}
            />
            <label className="flex flex-col gap-1 min-w-0">
              <span className="text-[13px] font-medium text-gray-600 dark:text-gray-300">Observação</span>
              <input
                maxLength={300}
                placeholder="(opcional)"
                className="campo"
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
              />
            </label>
          </div>
          {avisos && (
            <div role="alert" className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 px-3 py-2 text-[13px] text-amber-950 dark:text-amber-200 space-y-1">
              {avisos.map((a) => (
                <p key={a}>{a}</p>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={ocupado || !funcionario.length || !(valor > 0) || !dataValida(data)}
              onClick={() => lancar(Boolean(avisos))}
              className="botao-primario order-2 min-h-11 flex-1 text-sm"
            >
              {ocupado ? 'Lançando...' : avisos ? 'Está certo, lançar vale' : 'Lançar vale'}
            </button>
            <button
              type="button"
              onClick={() => {
                limparForm()
                setAbrindo(false)
              }}
              className="botao-secundario order-1 min-h-11 flex-1 text-sm"
            >
              Cancelar
            </button>
          </div>
          <p className="text-xs text-gray-600 dark:text-gray-300">
            O vale é lançado na hora, com a data {dataValida(data) ? formatarDataBr(data) : 'do relatório'}.
          </p>
        </div>
      ) : (
        <>
          {lista.length > 0 && (
            <p className="px-1 text-right text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">Total: {formatarMoeda(total)}</p>
          )}
          <BotaoAdicionar
            onClick={() => {
              setAbrindo(true)
              setOk(null)
            }}
          >
            Lançar vale
          </BotaoAdicionar>
        </>
      )}

      {dataValida(data) && papel !== 'noite' && (
        <Link to={`/vales?mes=${mes}`} className="inline-flex min-h-9 items-center text-[13px] font-semibold text-gray-700 hover:underline dark:text-gray-200">
          Ver os vales do mês de cada pessoa
        </Link>
      )}
    </div>
  )
}
