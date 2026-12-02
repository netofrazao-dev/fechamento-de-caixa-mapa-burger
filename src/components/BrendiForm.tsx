import { Smartphone } from 'lucide-react'
import type { DadosBrendi } from '../types/fechamento'
import { calcularTotalBrendi, formatarMoeda } from '../lib/calculations'
import CampoMoeda from './CampoMoeda'
import Secao from './Secao'
import { LinhaTotal, Subgrupo } from './ui'

interface Props {
  value: DadosBrendi
  onChange: (value: DadosBrendi) => void
  defaultAberto?: boolean
}

export default function BrendiForm({ value, onChange, defaultAberto }: Props) {
  const set = <K extends keyof DadosBrendi>(key: K, v: number) => onChange({ ...value, [key]: v })
  const total = calcularTotalBrendi(value)

  return (
    <Secao
      titulo="2. Brendi"
      icone={Smartphone}
      preenchido={total > 0 || value.dinheiro > 0}
      resumo={`Total ${formatarMoeda(total)}${value.dinheiro > 0 ? ` · dinheiro ${formatarMoeda(value.dinheiro)}` : ''}`}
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
          helper="Não soma no Total Brendi; entra só no Total Sistema da conferência."
        />
      </Subgrupo>
    </Secao>
  )
}
