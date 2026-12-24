import { Link } from 'react-router-dom'
import { formatarMoeda } from '../lib/calculations'
import type { ResumoPessoa } from '../lib/relatorioResumo'

interface Props {
  pessoas: ResumoPessoa[]
  /** Período do resumo (YYYY-MM-DD): o nome leva para os dias da pessoa no Histórico. */
  inicio: string
  fim: string
}

/** Quanto sobrou e faltou com cada pessoa no caixa. */
export default function ResumoPorPessoa({ pessoas, inicio, fim }: Props) {
  if (pessoas.length === 0) return null
  return (
    <section className="rounded-2xl bg-white dark:bg-gray-900 shadow-sm p-4 space-y-3" aria-label="Por quem fechou o caixa">
      <div>
        <h2 className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">Por quem fechou o caixa</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">Toque no nome para ver os dias da pessoa.</p>
      </div>
      <table className="w-full text-sm">
        <thead className="text-[11px] uppercase text-gray-500 dark:text-gray-400">
          <tr>
            <th scope="col" className="text-left font-semibold pb-1">Quem</th>
            <th scope="col" className="text-right font-semibold pb-1">Sobrou</th>
            <th scope="col" className="text-right font-semibold pb-1">Faltou</th>
          </tr>
        </thead>
        <tbody>
          {pessoas.map((p) => (
            <tr key={p.nome} className="border-t border-gray-100 dark:border-gray-800 align-top">
              <th scope="row" className="py-2.5 pr-2 text-left font-normal">
                {p.nome ? (
                  <Link
                    to={`/historico?de=${inicio}&ate=${fim}&busca=${encodeURIComponent(`fechou ${p.nome}`)}`}
                    className="font-semibold text-marca-800 dark:text-marca-300 underline underline-offset-2 break-words"
                  >
                    {p.nome}
                  </Link>
                ) : (
                  <span className="font-semibold text-gray-500 dark:text-gray-400">Sem nome (antigos)</span>
                )}
                <span className="block text-[11px] text-gray-500 dark:text-gray-400">
                  {p.fechamentos} fechamento{p.fechamentos > 1 ? 's' : ''} · {p.certos} {p.certos === 1 ? 'certo' : 'certos'}
                  {p.comAjuste > 0 && ` · ${p.comAjuste} com ajuste`}
                </span>
              </th>
              <Valor total={p.sobrou} vezes={p.vezesSobrou} cor="text-blue-700 dark:text-blue-400" />
              <Valor total={p.faltou} vezes={p.vezesFaltou} cor="text-red-700 dark:text-red-400" />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[11px] text-gray-500 dark:text-gray-400">
        Sobra e falta ficam separadas para uma não esconder a outra. É a diferença final, já com o ajuste manual quando teve.
      </p>
    </section>
  )
}

function Valor({ total, vezes, cor }: { total: number; vezes: number; cor: string }) {
  if (vezes === 0) return <td className="py-2.5 text-right text-gray-400 dark:text-gray-500">—</td>
  return (
    <td className="py-2.5 pl-4 text-right tabular-nums whitespace-nowrap">
      <span className={`font-semibold ${cor}`}>{formatarMoeda(total)}</span>
      <span className="block text-[11px] text-gray-500 dark:text-gray-400">{vezes === 1 ? '1 vez' : `${vezes} vezes`}</span>
    </td>
  )
}
