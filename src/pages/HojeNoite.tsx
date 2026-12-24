import { Link } from 'react-router-dom'
import { ChevronRight, CircleHelp } from 'lucide-react'
import { CaixaErro } from '../components/Avisos'
import CartaoNoite from '../components/CartaoNoite'
import { Pendencias, Saudacao, UltimasNoites } from '../components/Inicio'
import { IconeBloco, Pagina } from '../components/ui'
import { diaAnterior, somarDias } from '../lib/datas'
import { listarFechamentos } from '../lib/fechamentoService'
import { noitesPorTerminar } from '../lib/noite'
import { listarRelatorios } from '../lib/relatorioService'
import { diaDoTurno } from '../lib/turno'
import { useDados } from '../lib/useDados'
import { useRascunhosAbertos } from '../lib/useRascunhosAbertos'

/** Início do login da noite: a noite de hoje, o que ficou por terminar e as últimas noites. */
export default function HojeNoite() {
  // Depois da meia-noite, a noite em andamento ainda é a do dia anterior.
  const hoje = diaDoTurno('noite')
  const ontem = diaAnterior(hoje)
  const { rascunhos } = useRascunhosAbertos()
  const { dados, erro, recarregar } = useDados(
    `inicio-noite|${hoje}`,
    async () => {
      const periodo = { dataInicio: somarDias(hoje, -30), dataFim: hoje }
      const [fechamentos, relatorios] = await Promise.all([listarFechamentos(periodo), listarRelatorios(periodo)])
      return { fechamentos: fechamentos.filter((f) => f.turno === 'noite'), relatorios: relatorios.filter((r) => r.turno === 'noite') }
    },
    { erro: 'Não consegui carregar os dados agora.', intervaloMs: 120_000 },
  )

  const antes = (dados?.fechamentos ?? []).filter((f) => f.data < hoje)
  // Ontem sem nada só é cobrado quando o turno da noite já está sendo usado (teve alguma noite antes).
  const pendencias = dados ? noitesPorTerminar({ ontem, ...dados, rascunhos }).filter((p) => antes.length > 0 || !p.semNada) : []

  return (
    <Pagina>
      <Saudacao />
      {erro && <CaixaErro onTentarDeNovo={recarregar}>{erro} Os botões abaixo continuam funcionando.</CaixaErro>}
      <CartaoNoite
        dia={hoje}
        fechamento={dados?.fechamentos.find((f) => f.data === hoje)}
        relatorio={dados?.relatorios.find((r) => r.data === hoje)}
        rascunhos={rascunhos}
        carregando={!dados && !erro}
        falhou={Boolean(erro)}
      />
      <Pendencias itens={pendencias} />
      {dados && <UltimasNoites fechamentos={antes.slice(0, 7)} relatorios={dados.relatorios} />}
      <Link to="/ajuda" className="cartao linha-toque flex items-center gap-3 p-4">
        <IconeBloco icone={CircleHelp} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-gray-900 dark:text-gray-100">Como usar o sistema</span>
          <span className="block text-xs text-gray-600 dark:text-gray-300">Passo a passo do fechamento e do relatório da noite.</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-gray-400" aria-hidden />
      </Link>
    </Pagina>
  )
}
