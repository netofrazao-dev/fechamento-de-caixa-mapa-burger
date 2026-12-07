import { Link } from 'react-router-dom'
import { CheckCircle2, FileText, Moon, PencilLine, PlusSquare } from 'lucide-react'
import { formatarMoeda, STATUS_COLOR, STATUS_LABEL, totalVendasDoDia } from '../lib/calculations'
import { caixaDoRascunho, type RascunhoAberto } from '../lib/rascunhosAbertos'
import { formatarHoraRascunho } from '../lib/draft'
import { parametroTurno } from '../lib/turno'
import type { Fechamento, RelatorioDiario, Turno } from '../types/fechamento'

const caixa = 'rounded-2xl bg-white dark:bg-gray-900 shadow-sm'

interface Props {
  turno: Turno
  /** Dia dos cartões (hoje). */
  dia: string
  fechamento?: Fechamento
  relatorio?: RelatorioDiario
  /** Rascunhos abertos (deste aparelho e da nuvem): mostram "em andamento". */
  rascunhos: RascunhoAberto[]
  carregando: boolean
  falhou: boolean
  /** Fechamento ainda não feito aparece como botão laranja (o principal da tela). */
  destaque?: boolean
}

/** Situação do fechamento e do relatório de um turno no dia (feito, em andamento ou a fazer). */
export default function CartoesTurno({ turno, dia, fechamento, relatorio, rascunhos, carregando, falhou, destaque = true }: Props) {
  const noite = turno === 'noite'
  const doTurno = (r: RascunhoAberto) => (r.turno ?? 'manha') === turno
  const fechamentoEmAndamento = fechamento
    ? undefined
    : rascunhos.find((r) => r.tipo === 'fechamento' && !r.edicao && r.data === dia && doTurno(r))
  const relatorioEmAndamento = relatorio
    ? undefined
    : rascunhos.find((r) => r.tipo === 'relatorio' && !r.edicao && r.data === dia && doTurno(r))
  const fechamentoComAlteracoes = fechamento && rascunhos.some((r) => r.tipo === 'fechamento' && r.edicao && r.registroId === fechamento.id)
  const relatorioComAlteracoes = relatorio && rascunhos.some((r) => r.tipo === 'relatorio' && r.edicao && r.registroId === relatorio.id)
  const situacao = carregando ? 'Carregando...' : falhou ? 'Não consegui conferir agora' : 'Ainda não foi feito'
  const vendas = fechamento ? totalVendasDoDia(fechamento) : null

  return (
    <div className="grid grid-cols-2 gap-2">
      {fechamento ? (
        <Link to={`/fechamento/${fechamento.id}`} className={`${caixa} p-4 space-y-1.5`}>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-green-700 dark:text-green-400">
            <CheckCircle2 size={14} /> Fechamento feito
          </p>
          {vendas !== null ? (
            <div>
              <p className="text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(vendas)}</p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">vendas {noite ? 'da noite' : 'do dia'}</p>
            </div>
          ) : (
            <div>
              <p className="text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(fechamento.resultado.totalCaixa)}</p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">total do caixa</p>
            </div>
          )}
          <span className={`inline-block text-[10px] font-semibold rounded-full border px-2 py-0.5 ${STATUS_COLOR[fechamento.resultado.status]}`}>
            {STATUS_LABEL[fechamento.resultado.status]}
          </span>
          {fechamentoComAlteracoes && <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">Alterações não salvas</p>}
        </Link>
      ) : fechamentoEmAndamento ? (
        <Link
          to={fechamentoEmAndamento.link}
          className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-1.5"
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <PencilLine size={14} /> Fechamento em andamento
          </p>
          <p className="text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(caixaDoRascunho(fechamentoEmAndamento.dados))}</p>
          <p className="text-[11px] text-amber-800 dark:text-amber-300">
            Caixa até agora · salvo {formatarHoraRascunho(fechamentoEmAndamento.salvoEm)}. Toque para continuar.
          </p>
        </Link>
      ) : destaque ? (
        <Link
          to={`/novo${parametroTurno(turno, '?')}`}
          className="rounded-2xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 text-white p-4 space-y-1.5 shadow-md shadow-marca-900/20"
        >
          {noite ? <Moon size={20} /> : <PlusSquare size={20} />}
          <p className="font-semibold leading-tight">{noite ? 'Fazer o fechamento da noite' : 'Fazer o fechamento de hoje'}</p>
          <p className="text-[11px] font-medium text-white/85">{situacao}</p>
        </Link>
      ) : (
        <Link to={`/novo${parametroTurno(turno, '?')}`} className={`${caixa} p-4 space-y-1.5 border-2 border-dashed border-gray-300 dark:border-gray-700`}>
          <PlusSquare size={20} className="text-gray-600 dark:text-gray-300" />
          <p className="font-semibold leading-tight text-gray-900 dark:text-gray-100">Fechamento {noite ? 'da noite' : 'de hoje'}</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">{situacao}</p>
        </Link>
      )}

      {relatorio ? (
        <Link to={`/relatorios/${relatorio.id}`} className={`${caixa} p-4 space-y-1.5`}>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-green-700 dark:text-green-400">
            <CheckCircle2 size={14} /> Relatório feito
          </p>
          {noite ? (
            <p className="font-semibold leading-tight text-gray-900 dark:text-gray-100">Relatório da noite</p>
          ) : (
            <p className="text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">{relatorio.quantidadeVendida} vendidas</p>
          )}
          {relatorioComAlteracoes ? (
            <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">Alterações não salvas</p>
          ) : (
            <p className="text-[11px] text-gray-500 dark:text-gray-400">Toque para abrir ou enviar o PDF</p>
          )}
        </Link>
      ) : relatorioEmAndamento ? (
        <Link
          to={relatorioEmAndamento.link}
          className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-1.5"
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <PencilLine size={14} /> Relatório em andamento
          </p>
          <p className="font-semibold leading-tight text-gray-800 dark:text-gray-200">Relatório {noite ? 'da noite' : 'do dia'}</p>
          <p className="text-[11px] text-amber-800 dark:text-amber-300">
            Salvo {formatarHoraRascunho(relatorioEmAndamento.salvoEm)}. Toque para continuar.
          </p>
        </Link>
      ) : (
        <Link
          to={`/relatorios/novo?data=${dia}${parametroTurno(turno)}`}
          className={`${caixa} p-4 space-y-1.5 border-2 border-dashed ${destaque ? 'border-marca-300 dark:border-marca-900' : 'border-gray-300 dark:border-gray-700'}`}
        >
          <FileText size={20} className={destaque ? 'text-marca-700 dark:text-marca-400' : 'text-gray-600 dark:text-gray-300'} />
          <p className="font-semibold leading-tight text-gray-900 dark:text-gray-100">Fazer o relatório {noite ? 'da noite' : 'do dia'}</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">{situacao}</p>
        </Link>
      )}
    </div>
  )
}
