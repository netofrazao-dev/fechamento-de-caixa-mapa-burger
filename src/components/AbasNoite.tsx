import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import type { SituacaoEnvio } from '../lib/envioNoite'
import { ROTAS_NOITE, type AbaNoite, type SituacaoParte } from '../lib/noite'

type Tom = 'feito' | 'andamento' | 'falta'

const BUSCANDO: [string, Tom] = ['Buscando...', 'falta']
const PARTE: Record<SituacaoParte, [texto: string, tom: Tom]> = {
  buscando: BUSCANDO,
  vazio: ['Falta preencher', 'falta'],
  preenchendo: ['Preenchendo', 'andamento'],
  salvo: ['Salvo', 'feito'],
  mudou: ['Falta salvar', 'andamento'],
}
const ENVIO: Record<SituacaoEnvio | 'buscando', [texto: string, tom: Tom]> = {
  buscando: BUSCANDO,
  falta: ['Falta enviar', 'falta'],
  enviado: ['Enviado', 'feito'],
  mudou: ['Envie de novo', 'andamento'],
}

const COR_TEXTO: Record<Tom, string> = {
  feito: 'text-green-700 dark:text-green-400',
  andamento: 'text-marca-800 dark:text-marca-300',
  falta: 'text-gray-600 dark:text-gray-300',
}

interface Props {
  atual: AbaNoite
  /** Computador: o fechamento e o relatório estão os dois na tela (as duas abas ficam marcadas). */
  ladoALado: boolean
  /** "?data=...", para continuar na mesma noite ao trocar de aba. */
  busca: string
  fechamento: SituacaoParte
  relatorio: SituacaoParte
  envio: SituacaoEnvio | 'buscando'
  /** Noite que já passou: não cobra o envio (só o da última noite fica guardado). */
  antiga: boolean
}

/**
 * As três partes da entrega da noite, sempre à mão no topo da tela: dá para ir e voltar a qualquer
 * hora (nada se perde) e ver de relance o que já foi feito e o que falta.
 */
export default function AbasNoite({ atual, ladoALado, busca, fechamento, relatorio, envio, antiga }: Props) {
  const abas: { aba: AbaNoite; titulo: string; situacao: [string, Tom] }[] = [
    { aba: 'fechamento', titulo: 'Fechamento', situacao: PARTE[fechamento] },
    { aba: 'relatorio', titulo: 'Relatório', situacao: PARTE[relatorio] },
    { aba: 'enviar', titulo: 'Enviar', situacao: antiga && envio === 'falta' ? ['Mandar o PDF', 'falta'] : ENVIO[envio] },
  ]
  return (
    <nav
      aria-label="Entrega da noite"
      className="sticky top-0 z-10 -mx-4 bg-[#e3e6eb]/95 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 backdrop-blur lg:static lg:col-start-2 lg:row-start-1 lg:mx-0 lg:bg-transparent lg:p-0 dark:bg-gray-950/95"
    >
      <ol className="grid grid-cols-3 gap-1 rounded-2xl bg-gray-200/80 p-1 dark:bg-gray-900">
        {abas.map(({ aba, titulo, situacao: [texto, tom] }, i) => {
          const aqui = aba === atual || (ladoALado && aba !== 'enviar')
          return (
            <li key={aba}>
              <Link
                to={{ pathname: ROTAS_NOITE[aba], search: busca }}
                replace
                aria-current={aba === atual ? 'step' : undefined}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 transition-colors ${
                  aqui ? 'bg-white shadow-sm dark:bg-gray-800' : 'hover:bg-white/50 dark:hover:bg-gray-800/50'
                }`}
              >
                <span className="flex items-center gap-1.5 max-[389px]:gap-1">
                  <span
                    aria-hidden
                    className={`flex h-5 w-5 max-[389px]:h-4.5 max-[389px]:w-4.5 max-[340px]:hidden shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      tom === 'feito'
                        ? 'bg-green-700 text-white dark:bg-green-600'
                        : aqui
                          ? 'bg-marca-700 text-white'
                          : tom === 'andamento'
                            ? 'bg-marca-100 text-marca-800 dark:bg-marca-950 dark:text-marca-300'
                            : 'bg-gray-300/70 text-gray-700 dark:bg-gray-700 dark:text-gray-200'
                    }`}
                  >
                    {tom === 'feito' ? <Check size={12} strokeWidth={3.5} /> : i + 1}
                  </span>
                  <span className={`text-[13px] max-[389px]:text-xs ${aqui ? 'font-extrabold text-gray-900 dark:text-gray-50' : 'font-semibold text-gray-700 dark:text-gray-200'}`}>
                    {titulo}
                  </span>
                </span>
                <span className={`text-xs font-medium leading-tight ${COR_TEXTO[tom]}`}>{texto}</span>
              </Link>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
