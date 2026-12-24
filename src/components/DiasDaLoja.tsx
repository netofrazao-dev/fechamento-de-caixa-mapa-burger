import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarX2, Store, X } from 'lucide-react'
import { diaDaSemana, formatarDataBr, formatarDiaMes } from '../lib/datas'
import { mensagemErro } from '../lib/erros'
import { desmarcarLojaFechada, marcarLojaFechada, type DiaLojaFechada } from '../lib/lojaFechadaService'
import { plural } from '../lib/texto'

/** Marca ou desmarca um dia, uma vez por toque, e avisa se não deu. */
function useMarcar(onMudou: () => void) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  async function executar(acao: () => Promise<void>) {
    if (ocupado) return
    setOcupado(true)
    setErro(null)
    try {
      await acao()
      onMudou()
    } catch (e) {
      setErro(mensagemErro(e, 'Não consegui salvar.'))
    } finally {
      setOcupado(false)
    }
  }
  const aviso = erro && (
    <p role="alert" className="text-sm font-medium text-red-800 dark:text-red-300">
      {erro}
    </p>
  )
  return { ocupado, executar, aviso }
}

interface Props {
  /** Dias sem fechamento (já sem os marcados como loja fechada). */
  dias: string[]
  /** Fim da frase do título: "no período", "em novembro", "nesta semana". */
  contexto: string
  /** Chamado depois de marcar (para recarregar). */
  onMudou: () => void
  /** Mostra só os últimos N dias (períodos longos). */
  limite?: number
}

/** Dias sem fechamento: tocando num dia dá para lançar o fechamento dele ou marcar que a loja não abriu (folga, feriado). */
export function DiasSemFechamento({ dias, contexto, onMudou, limite = dias.length }: Props) {
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const { ocupado, executar, aviso } = useMarcar(onMudou)
  if (dias.length === 0) return null
  const escolhido = selecionado && dias.includes(selecionado) ? selecionado : null
  return (
    <section
      aria-label="Dias sem fechamento"
      className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/40"
    >
      <div className="text-amber-950 dark:text-amber-200">
        <h2 className="flex items-center gap-1.5 text-sm font-bold">
          <CalendarX2 size={17} className="shrink-0" aria-hidden /> {plural(dias.length, 'dia')} sem fechamento {contexto}
        </h2>
        <p className="mt-0.5 text-xs">Toque no dia para lançar o fechamento ou dizer que a loja não abriu.</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {dias.slice(-limite).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={escolhido === d}
            aria-label={formatarDiaMes(d)}
            title={diaDaSemana(d)}
            onClick={() => setSelecionado(escolhido === d ? null : d)}
            className={`min-h-9 rounded-xl px-3 text-[13px] font-semibold transition-colors ${
              escolhido === d
                ? 'bg-amber-900 text-white dark:bg-amber-200 dark:text-amber-950'
                : 'bg-white text-amber-950 shadow-sm hover:bg-amber-100 dark:bg-gray-900 dark:text-amber-100 dark:hover:bg-gray-800'
            }`}
          >
            <span className="font-normal opacity-80">{diaDaSemana(d).slice(0, 3)}</span> {formatarDiaMes(d)}
          </button>
        ))}
      </div>
      {escolhido && (
        <div className="surgir flex flex-wrap gap-2 border-t border-amber-200/80 pt-3 dark:border-amber-900/70">
          <Link to={`/novo?data=${escolhido}`} className="botao-primario inline-flex min-h-10 items-center px-4 text-sm">
            Lançar fechamento de {formatarDiaMes(escolhido)}
          </Link>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => executar(() => marcarLojaFechada(escolhido))}
            className="flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-amber-950 shadow-sm hover:bg-amber-100 disabled:opacity-50 dark:bg-gray-900 dark:text-amber-100 dark:hover:bg-gray-800"
          >
            <Store size={16} aria-hidden /> {ocupado ? 'Salvando...' : `A loja não abriu em ${formatarDiaMes(escolhido)}`}
          </button>
        </div>
      )}
      {aviso}
    </section>
  )
}

/** Dias marcados como loja fechada, cada um com o "desfazer". */
export function DiasLojaFechada({ dias, onMudou }: { dias: DiaLojaFechada[]; onMudou: () => void }) {
  const { ocupado, executar, aviso } = useMarcar(onMudou)
  if (dias.length === 0) return null
  return (
    <section aria-label="Dias de loja fechada" className="cartao space-y-2.5 p-4">
      <h2 className="flex items-center gap-1.5 text-sm font-bold text-gray-800 dark:text-gray-200">
        <Store size={16} className="shrink-0" aria-hidden /> Loja fechada em {plural(dias.length, 'dia')}
      </h2>
      <div className="flex flex-wrap gap-1.5">
        {dias.map((f) => (
          <span
            key={f.data}
            className="flex items-center rounded-xl bg-gray-100 pl-3 text-[13px] text-gray-800 dark:bg-gray-800 dark:text-gray-200"
            title={`Marcado ${f.usuario ? `por ${f.usuario} ` : ''}em ${formatarDataBr(f.marcadoEm.slice(0, 10))}`}
          >
            {formatarDiaMes(f.data)}
            {f.motivo && ` · ${f.motivo}`}
            <button
              type="button"
              disabled={ocupado}
              onClick={() => executar(() => desmarcarLojaFechada(f.data))}
              className="flex h-9 w-9 items-center justify-center text-gray-500 hover:text-red-700 disabled:opacity-40 dark:text-gray-400 dark:hover:text-red-400"
              aria-label={`Desfazer loja fechada em ${formatarDiaMes(f.data)}`}
              title="Desfazer"
            >
              <X size={15} />
            </button>
          </span>
        ))}
      </div>
      {aviso}
    </section>
  )
}
