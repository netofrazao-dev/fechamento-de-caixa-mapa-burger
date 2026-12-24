import { Banknote } from 'lucide-react'
import { formatarMoeda } from '../lib/calculations'
import type { RetiradasPeriodo } from '../lib/sangrias'
import BarrasHorizontais from './graficos/BarrasHorizontais'
import { Aviso, Bloco } from './ui'

/**
 * Quanto saiu do dinheiro do caixa no período (compras, pagamentos e vales), com as compras no PIX
 * do patrão à parte (não saem do caixa). `no` = "no mês" ou "na semana".
 */
export default function RetiradasCaixa({ retiradas, no }: { retiradas: RetiradasPeriodo; no: string }) {
  if (retiradas.total <= 0 && retiradas.pix <= 0) return null
  return (
    <Bloco icone={Banknote} titulo="Retiradas do caixa (sangrias)">
      <p className="-mt-2 text-xs text-gray-600 dark:text-gray-300">O que saiu do dinheiro do caixa {no}, pelos relatórios e pelos vales.</p>
      {retiradas.total > 0 && (
        <BarrasHorizontais
          itens={[
            { rotulo: 'Compras ($)', valor: retiradas.compras },
            { rotulo: 'Pagamentos', valor: retiradas.pagamentos },
            { rotulo: 'Vales', valor: retiradas.vales },
          ]}
          porcentagem
          total
          rotuloTotal="Total retirado do caixa"
          descricao={`Retiradas do caixa ${no} por tipo`}
        />
      )}
      {retiradas.pix > 0 && (
        <Aviso tom="info">
          <span className="flex justify-between gap-3">
            Compras no PIX do patrão (fora do total) <strong className="shrink-0 tabular-nums">{formatarMoeda(retiradas.pix)}</strong>
          </span>
        </Aviso>
      )}
    </Bloco>
  )
}
