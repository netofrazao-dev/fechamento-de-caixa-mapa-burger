import { TrendingUp } from 'lucide-react'
import type { DadosBrendi } from '../types/fechamento'
import { formatarMoeda, totalVendasDoDia, vendasDoBrendi } from '../lib/calculations'
import CampoMoeda from './CampoMoeda'
import { CabecalhoBloco } from './ui'

interface Props {
  totalVendasLC: number
  onTotalVendasLCChange: (v: number) => void
  brendi: DadosBrendi
}

/**
 * Total de vendas do dia = "Total de vendas" que o LC mostra (ele já desconta a
 * abertura do caixa) + todos os valores do Brendi, com o dinheiro.
 */
export default function VendasDiaCard({ totalVendasLC, onTotalVendasLCChange, brendi }: Props) {
  const total = totalVendasDoDia({ totalVendasLC, brendi })
  return (
    <section className="cartao p-4 space-y-4">
      <CabecalhoBloco icone={TrendingUp} titulo="4. Total de vendas do dia" subtitulo="Vendas do LC + tudo do Brendi, com o dinheiro." />

      <CampoMoeda
        label="Total de vendas (LC)"
        value={totalVendasLC}
        onChange={onTotalVendasLCChange}
        somavel={false}
        helper='O valor "Total de vendas" que aparece no LC (ele já desconta a abertura do caixa).'
      />

      <div className="flex items-center justify-between gap-3 rounded-xl bg-marca-50 dark:bg-marca-950/40 ring-1 ring-marca-200 dark:ring-marca-900 px-3.5 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-marca-900 dark:text-marca-200">Total de vendas do dia</p>
          <p className="text-[11px] text-gray-600 dark:text-gray-400">
            Vendas LC {formatarMoeda(totalVendasLC)} + Brendi {formatarMoeda(vendasDoBrendi(brendi))}
          </p>
        </div>
        <span className="text-lg font-extrabold tabular-nums text-gray-900 dark:text-gray-50">
          {total === null ? '—' : formatarMoeda(total)}
        </span>
      </div>
      {total === null && (
        <p className="text-[11px] text-gray-500 dark:text-gray-400 -mt-2">Preencha o "Total de vendas" do LC para ver o total do dia.</p>
      )}
    </section>
  )
}
