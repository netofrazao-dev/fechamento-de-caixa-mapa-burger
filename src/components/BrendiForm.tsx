import { Smartphone } from 'lucide-react'
import type { DadosBrendi } from '../types/fechamento'
import { calcularTotalBrendi, formatarMoeda } from '../lib/calculations'
import CampoMoeda from './CampoMoeda'
import Secao from './Secao'
import { LinhaTotal, Subgrupo } from './ui'

interface Props {
  value: DadosBrendi
  onChange: (value: DadosBrendi) => void
  /** Observação da parte do Brendi (só informação, sem ajuste). */
  observacao: string
  onObservacaoChange: (texto: string) => void
  defaultAberto?: boolean
}

export default function BrendiForm({ value, onChange, observacao, onObservacaoChange, defaultAberto }: Props) {
  const set = <K extends keyof DadosBrendi>(key: K, v: number) => onChange({ ...value, [key]: v })
  const total = calcularTotalBrendi(value)

  return (
    <Secao
      titulo="2. Brendi"
      lugar="brendi"
      icone={Smartphone}
      preenchido={total > 0 || value.dinheiro > 0 || Boolean(observacao.trim())}
      resumo={`Total ${formatarMoeda(total)}${value.dinheiro > 0 ? ` · dinheiro ${formatarMoeda(value.dinheiro)}` : ''}${observacao.trim() ? ' · com observação' : ''}`}
      defaultAberto={defaultAberto}
      ajuda="Vendas do Brendi (delivery)."
    >
      <Subgrupo titulo="Entram no total">
        <div className="grid grid-cols-2 gap-3">
          <CampoMoeda label="PIX" value={value.pix} onChange={(v) => set('pix', v)} />
          <CampoMoeda label="Débito" value={value.debito} onChange={(v) => set('debito', v)} />
          <CampoMoeda label="Crédito" value={value.credito} onChange={(v) => set('credito', v)} />
          <CampoMoeda label="Crédito Online" value={value.creditoOnline} onChange={(v) => set('creditoOnline', v)} />
        </div>
      </Subgrupo>
      <LinhaTotal rotulo="Total Brendi" valor={total} />

      <Subgrupo titulo="Dinheiro do Brendi (fora do total)" apagado>
        <CampoMoeda
          label="Dinheiro"
          value={value.dinheiro}
          onChange={(v) => set('dinheiro', v)}
          helper="Não soma no Total Brendi. Entra no Total Sistema da conferência e no total de vendas do dia."
        />
      </Subgrupo>

      <label className="flex flex-col gap-1">
        <span className="text-[13px] font-medium text-gray-600 dark:text-gray-300">Observação do Brendi (opcional)</span>
        <textarea
          rows={2}
          maxLength={500}
          placeholder="Ex.: comanda 1234 do Brendi, paga em dinheiro no balcão."
          className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm outline-none focus:border-marca-500 dark:focus:border-marca-500"
          value={observacao}
          onChange={(e) => onObservacaoChange(e.target.value)}
        />
        <span className="text-[11px] text-gray-500 dark:text-gray-400">Só para explicar algo do Brendi. Não mexe em nenhuma conta.</span>
      </label>
    </Secao>
  )
}
