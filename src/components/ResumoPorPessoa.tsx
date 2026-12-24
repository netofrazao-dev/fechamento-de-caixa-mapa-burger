import { UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatarMoeda } from '../lib/calculations'
import { COR_DIFERENCA, type ResumoPessoa } from '../lib/relatorioResumo'
import { plural } from '../lib/texto'
import { Bloco } from './ui'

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
    <Bloco icone={UsersRound} titulo="Por quem fechou o caixa">
      <p className="-mt-2 text-xs text-gray-600 dark:text-gray-300">Toque no nome para ver os dias da pessoa.</p>
      <table className="w-full text-sm">
        <thead className="text-xs text-gray-600 dark:text-gray-300">
          <tr>
            <th scope="col" className="pb-1.5 text-left font-semibold">
              Quem
            </th>
            <th scope="col" className="pb-1.5 text-right font-semibold">
              Sobrou
            </th>
            <th scope="col" className="pb-1.5 text-right font-semibold">
              Faltou
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 border-t border-gray-200 dark:divide-gray-800 dark:border-gray-700">
          {pessoas.map((p) => (
            <tr key={p.nome} className="align-top">
              <th scope="row" className="py-2.5 pr-2 text-left font-normal">
                {p.nome ? (
                  <Link
                    to={`/historico?de=${inicio}&ate=${fim}&busca=${encodeURIComponent(`fechou ${p.nome}`)}`}
                    className="font-semibold break-words text-marca-800 underline underline-offset-2 dark:text-marca-300"
                  >
                    {p.nome}
                  </Link>
                ) : (
                  <span className="font-semibold text-gray-600 dark:text-gray-300">Sem nome (antigos)</span>
                )}
                <span className="block text-xs text-gray-600 dark:text-gray-300">
                  {plural(p.fechamentos, 'fechamento')} · {plural(p.certos, 'certo')}
                  {p.comAjuste > 0 && ` · ${p.comAjuste} com ajuste`}
                </span>
              </th>
              <Valor total={p.sobrou} vezes={p.vezesSobrou} cor={COR_DIFERENCA.sobrou} />
              <Valor total={p.faltou} vezes={p.vezesFaltou} cor={COR_DIFERENCA.faltou} />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-gray-600 dark:text-gray-300">
        Sobra e falta ficam separadas para uma não esconder a outra. É a diferença final, já com o ajuste manual quando teve.
      </p>
    </Bloco>
  )
}

function Valor({ total, vezes, cor }: { total: number; vezes: number; cor: string }) {
  if (vezes === 0) return <td className="py-2.5 text-right text-gray-500 dark:text-gray-400">—</td>
  return (
    <td className="py-2.5 pl-4 text-right whitespace-nowrap tabular-nums">
      <span className={`font-semibold ${cor}`}>{formatarMoeda(total)}</span>
      <span className="block text-xs text-gray-600 dark:text-gray-300">{plural(vezes, 'vez', 'vezes')}</span>
    </td>
  )
}
