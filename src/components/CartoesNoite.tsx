import { Link } from 'react-router-dom'
import { CheckCircle2, FileText, Moon, PencilLine, type LucideIcon } from 'lucide-react'
import { formatarMoeda, STATUS_COLOR, STATUS_LABEL, totalVendasDoDia } from '../lib/calculations'
import { caixaDoRascunho, type RascunhoAberto } from '../lib/rascunhosAbertos'
import { formatarHoraRascunho } from '../lib/draft'
import type { Fechamento, RelatorioDiario } from '../types/fechamento'

const caixa = 'rounded-2xl bg-white dark:bg-gray-900 shadow-sm'

interface Props {
  /** Dia dos cartões (a noite em andamento). */
  dia: string
  fechamento?: Fechamento
  relatorio?: RelatorioDiario
  /** Rascunhos abertos (deste aparelho e da nuvem): mostram "em andamento". */
  rascunhos: RascunhoAberto[]
  carregando: boolean
  falhou: boolean
}

/** Situação do fechamento e do relatório da noite (feito, em andamento ou a fazer). */
export default function CartoesNoite({ dia, fechamento, relatorio, rascunhos, carregando, falhou }: Props) {
  const daNoite = (r: RascunhoAberto) => r.turno === 'noite'
  const fechamentoEmAndamento = fechamento
    ? undefined
    : rascunhos.find((r) => r.tipo === 'fechamento' && !r.edicao && r.data === dia && daNoite(r))
  const relatorioEmAndamento = relatorio
    ? undefined
    : rascunhos.find((r) => r.tipo === 'relatorio' && !r.edicao && r.data === dia && daNoite(r))
  const fechamentoComAlteracoes = fechamento && rascunhos.some((r) => r.tipo === 'fechamento' && r.edicao && r.registroId === fechamento.id)
  const relatorioComAlteracoes = relatorio && rascunhos.some((r) => r.tipo === 'relatorio' && r.edicao && r.registroId === relatorio.id)
  const situacao = carregando ? 'Carregando...' : falhou ? 'Não consegui conferir agora' : 'Ainda não foi feito'
  const vendas = fechamento ? totalVendasDoDia(fechamento) : null
  // Os dois são entregues juntos, antes de quem fecha o caixa ir embora: diz o que ainda falta.
  const entrega =
    fechamento && relatorio
      ? fechamentoComAlteracoes || relatorioComAlteracoes
        ? 'Tem alteração sem salvar: abra e toque em Salvar.'
        : 'Noite completa: fechamento e relatório salvos.'
      : fechamento
        ? 'Falta o relatório para entregar a noite.'
        : relatorio
          ? 'Falta o fechamento para entregar a noite.'
          : 'Para entregar antes de ir embora: o fechamento e, em seguida, o relatório.'

  return (
    <div className="space-y-2">
      {!carregando && !falhou && <p className="px-1 text-sm text-gray-600 dark:text-gray-300">{entrega}</p>}
      <div className="grid grid-cols-2 gap-2">
        {fechamento ? (
          <Link to={`/fechamento/${fechamento.id}`} className={`${caixa} p-4 space-y-1.5`}>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-green-700 dark:text-green-400">
              <CheckCircle2 size={14} /> Fechamento feito
            </p>
            {vendas !== null ? (
              <div>
                <p className="text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(vendas)}</p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">vendas da noite</p>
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
            {fechamento.responsavel && <p className="text-[11px] text-gray-600 dark:text-gray-300">por {fechamento.responsavel}</p>}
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
        ) : (
          <CartaoAFazer to="/novo" icone={Moon} titulo="Fazer o fechamento da noite" situacao={situacao} proximo />
        )}

        {relatorio ? (
          <Link to={`/relatorios/${relatorio.id}`} className={`${caixa} p-4 space-y-1.5`}>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-green-700 dark:text-green-400">
              <CheckCircle2 size={14} /> Relatório feito
            </p>
            <p className="font-semibold leading-tight text-gray-900 dark:text-gray-100">Relatório da noite</p>
            {relatorio.responsavel && <p className="text-[11px] text-gray-600 dark:text-gray-300">por {relatorio.responsavel}</p>}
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
            <p className="font-semibold leading-tight text-gray-800 dark:text-gray-200">Relatório da noite</p>
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              Salvo {formatarHoraRascunho(relatorioEmAndamento.salvoEm)}. Toque para continuar.
            </p>
          </Link>
        ) : (
          <CartaoAFazer to={`/relatorios/novo?data=${dia}`} icone={FileText} titulo="Fazer o relatório da noite" situacao={situacao} proximo={Boolean(fechamento)} />
        )}
      </div>
    </div>
  )
}

/** Cartão do que ainda não foi feito. O laranja cheio é o próximo passo. */
function CartaoAFazer({ to, icone: Icone, titulo, situacao, proximo }: { to: string; icone: LucideIcon; titulo: string; situacao: string; proximo: boolean }) {
  return proximo ? (
    <Link
      to={to}
      className="rounded-2xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 text-white p-4 space-y-1.5 shadow-md shadow-marca-900/20"
    >
      <Icone size={20} />
      <p className="font-semibold leading-tight">{titulo}</p>
      <p className="text-[11px] font-medium text-white/85">{situacao}</p>
    </Link>
  ) : (
    <Link to={to} className={`${caixa} p-4 space-y-1.5 border-2 border-dashed border-marca-300 dark:border-marca-900`}>
      <Icone size={20} className="text-marca-700 dark:text-marca-400" />
      <p className="font-semibold leading-tight text-gray-900 dark:text-gray-100">{titulo}</p>
      <p className="text-[11px] text-gray-500 dark:text-gray-400">{situacao}</p>
    </Link>
  )
}
