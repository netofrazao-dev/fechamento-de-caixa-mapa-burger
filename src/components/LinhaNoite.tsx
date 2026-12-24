import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, FileText } from 'lucide-react'
import { formatarMoeda } from '../lib/calculations'
import { diaDaSemana, formatarDataBr } from '../lib/datas'
import { parametroTurno } from '../lib/turno'
import type { Fechamento, RelatorioDiario, Turno } from '../types/fechamento'
import { SeloManha, SeloResultado } from './ui'

/** Dia da semana e número do dia, como numa folhinha: acha-se o dia de relance. */
export function Folhinha({ data }: { data: string }) {
  return (
    <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-gray-100 dark:bg-gray-800">
      <span aria-hidden className="text-[11px] leading-none font-semibold text-gray-600 dark:text-gray-300">
        {diaDaSemana(data).slice(0, 3)}
      </span>
      <span aria-hidden className="mt-0.5 text-[17px] leading-none font-extrabold text-gray-900 dark:text-gray-50">
        {data.slice(8, 10)}
      </span>
      <span className="sr-only">
        {formatarDataBr(data)}, {diaDaSemana(data)}
      </span>
    </span>
  )
}

interface Props {
  data: string
  turno: Turno
  fechamento?: Fechamento
  relatorio?: RelatorioDiario
  /** Mostra também o atalho do relatório e, no que falta, o botão para fazer. */
  comAtalhos?: boolean
}

/** Uma noite na lista: quem fechou, o total e como fechou. A linha inteira abre o fechamento. */
export default function LinhaNoite({ data, turno, fechamento: f, relatorio, comAtalhos }: Props) {
  const novo = (rota: string) => `${rota}?data=${data}${parametroTurno(turno)}`
  return (
    <div className="linha-toque relative flex items-center gap-3 px-4 py-2.5">
      <Folhinha data={data} />
      <div className="min-w-0 flex-1">
        <Link
          to={f ? `/fechamento/${f.id}` : `/relatorios/${relatorio?.id}`}
          className="block truncate text-sm font-semibold text-gray-900 after:absolute after:inset-0 dark:text-gray-100"
        >
          {f ? f.responsavel || 'Fechamento' : 'Relatório'}
        </Link>
        {turno === 'manha' && <SeloManha />}
        {!f && <Falta oQue="Sem fechamento" para={comAtalhos && novo('/novo')}>Lançar fechamento</Falta>}
        {!relatorio && <Falta oQue="Sem relatório" para={comAtalhos && novo('/relatorios/novo')}>Fazer relatório</Falta>}
      </div>
      {comAtalhos && f && relatorio && (
        <Link
          to={`/relatorios/${relatorio.id}`}
          className="relative z-10 hidden items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200/70 lg:inline-flex dark:text-gray-300 dark:hover:bg-gray-700"
        >
          <FileText size={15} aria-hidden /> Relatório
        </Link>
      )}
      {f && (
        <div className="flex shrink-0 flex-col items-end gap-1 lg:flex-row lg:items-center lg:gap-3">
          <span className="text-sm font-bold tabular-nums text-gray-900 dark:text-gray-50">{formatarMoeda(f.resultado.totalCaixa)}</span>
          <span className="flex justify-end lg:min-w-34">
            <SeloResultado status={f.resultado.status} diferenca={f.resultado.diferencaFinal} />
          </span>
        </div>
      )}
      <ChevronRight size={17} className="-ml-1 shrink-0 text-gray-400" aria-hidden />
    </div>
  )
}

function Falta({ oQue, para, children }: { oQue: string; para?: string | false; children: ReactNode }) {
  const cor = 'text-xs font-semibold text-amber-800 dark:text-amber-300'
  if (!para) return <span className={`block ${cor}`}>{oQue}</span>
  return (
    <Link to={para} className={`relative z-10 -my-1 -ml-1 inline-flex min-h-8 items-center rounded-lg px-1 underline underline-offset-2 ${cor}`}>
      <span className="sr-only">{oQue}: </span>
      {children}
    </Link>
  )
}
