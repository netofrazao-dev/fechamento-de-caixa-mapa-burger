import { memo } from 'react'
import { Info } from 'lucide-react'
import { formatarMoeda, totalMarmitas } from '../lib/calculations'
import type { ConteudoFechamento } from '../lib/mesclagem'
import { plural } from '../lib/texto'
import { somarValores } from '../lib/vales'
import type { ResultadoCalculado } from '../types/fechamento'
import BlocoLugar from './BlocoLugar'
import BlocoPrints from './BlocoPrints'
import BrendiForm from './BrendiForm'
import LCForm from './LCForm'
import ResultadoCard from './ResultadoCard'
import VendasDiaCard from './VendasDiaCard'

interface Props {
  c: ConteudoFechamento
  mudar: (m: Partial<ConteudoFechamento>) => void
  resultado: ResultadoCalculado
  /** Ainda não dá para dizer se o caixa fechou (tela da noite). */
  faltaSistema?: boolean
}

/** Os campos do fechamento do caixa, de cima para baixo (LC, Brendi, conferência, vendas e prints). */
function CamposFechamento({ c, mudar, resultado, faltaSistema }: Props) {
  const { marmitas, sangrias } = c
  return (
    <>
      {marmitas.length > 0 && (
        // Fechamentos antigos têm as marmitas contadas aqui. Agora a contagem fica no Relatório do dia.
        <p className="flex gap-2 rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 p-3.5 text-sm text-blue-900 dark:text-blue-200">
          <Info size={16} className="shrink-0 mt-0.5" />
          <span>
            Este fechamento tem {plural(totalMarmitas(marmitas), 'marmita contada', 'marmitas contadas')} aqui (antes da mudança). Agora as marmitas são
            contadas no <strong>Relatório do dia</strong>.
          </span>
        </p>
      )}

      <LCForm
        value={c.lc}
        onChange={(lc) => mudar({ lc })}
        defaultAberto
        suprimento={c.suprimento}
        suprimentoObs={c.suprimentoObs}
        onSuprimentoChange={(suprimento, suprimentoObs) => mudar({ suprimento, suprimentoObs })}
      />
      <BrendiForm
        value={c.brendi}
        onChange={(brendi) => mudar({ brendi })}
        defaultAberto
        observacao={c.brendiObs}
        onObservacaoChange={(brendiObs) => mudar({ brendiObs })}
      />
      {sangrias.length > 0 && (
        // Fechamentos antigos podem ter sangrias lançadas aqui. Agora elas ficam só no Relatório do dia.
        <div className="rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 p-3.5 text-sm text-blue-900 dark:text-blue-200 space-y-2">
          <p className="flex gap-2">
            <Info size={16} className="shrink-0 mt-0.5" />
            <span>
              Este fechamento tem {plural(sangrias.length, 'sangria lançada', 'sangrias lançadas')} antes (
              {formatarMoeda(somarValores(sangrias.map((s) => s.valor)))}):{' '}
              {sangrias.map((s) => s.motivo.trim() || 'sem motivo').join(', ')}. Agora as sangrias ficam só no{' '}
              <strong>Relatório do dia</strong>.
            </span>
          </p>
          <button type="button" onClick={() => mudar({ sangrias: [] })} className="text-xs font-semibold underline">
            Tirar do fechamento (lance no relatório)
          </button>
        </div>
      )}
      <BlocoLugar lugar="conferencia">
        <ResultadoCard
          resultado={resultado}
          totalLCSistema={c.totalLCSistema}
          onTotalLCSistemaChange={(totalLCSistema) => mudar({ totalLCSistema })}
          ajuste={c.ajuste}
          onAjusteChange={(ajuste) => mudar({ ajuste })}
          observacoes={c.observacoes}
          onObservacoesChange={(observacoes) => mudar({ observacoes })}
          faltaSistema={faltaSistema}
        />
      </BlocoLugar>
      <BlocoLugar lugar="vendas">
        <VendasDiaCard totalVendasLC={c.totalVendasLC} onTotalVendasLCChange={(totalVendasLC) => mudar({ totalVendasLC })} brendi={c.brendi} />
      </BlocoLugar>
      <BlocoLugar lugar="prints">
        <BlocoPrints titulo="5. Prints" subtitulo="Vão junto no PDF do WhatsApp." imagem1={c.imagem1} imagem2={c.imagem2} onChange={mudar} />
      </BlocoLugar>
    </>
  )
}

export default memo(CamposFechamento)
