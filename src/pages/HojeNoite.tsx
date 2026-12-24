import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ChevronRight, CircleHelp, Moon } from 'lucide-react'
import { listarFechamentos } from '../lib/fechamentoService'
import { listarRelatorios } from '../lib/relatorioService'
import { formatarMoeda, STATUS_COLOR, STATUS_LABEL, totalVendasDoDia } from '../lib/calculations'
import { listarRascunhosAbertos, rascunhosDoAparelho, type RascunhoAberto } from '../lib/rascunhosAbertos'
import { useAtualizacaoAutomatica, veioDaAtualizacao } from '../lib/useAtualizarAoVoltar'
import { diaAnterior, diaDaSemana, formatarDataBr, formatarDiaMes, somarDias } from '../lib/datas'
import { diaDoTurno, HORA_FIM_DA_NOITE, noitePassouDaMeiaNoite } from '../lib/turno'
import CartoesTurno from '../components/CartoesTurno'
import { CaixaErro } from '../components/Avisos'
import { IconeBloco } from '../components/ui'
import type { Fechamento, RelatorioDiario } from '../types/fechamento'

function saudacao(): string {
  const h = new Date().getHours()
  if (h < HORA_FIM_DA_NOITE) return 'Boa noite'
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

/** Início do login da noite: o fechamento e o relatório da noite de hoje e as últimas noites. */
export default function HojeNoite() {
  // Depois da meia-noite, a noite em andamento ainda é a do dia anterior.
  const hoje = diaDoTurno('noite')
  const madrugada = noitePassouDaMeiaNoite()
  const ontem = diaAnterior(hoje)
  const [dados, setDados] = useState<{ fechamentos: Fechamento[]; relatorios: RelatorioDiario[] } | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const [rascunhos, setRascunhos] = useState<RascunhoAberto[]>(() => rascunhosDoAparelho())
  const versaoAuto = useAtualizacaoAutomatica(120_000)
  const vistaAuto = useRef(versaoAuto)

  useEffect(() => {
    let ativo = true
    const automatica = veioDaAtualizacao(vistaAuto, versaoAuto)
    const inicio = somarDias(hoje, -30)
    Promise.all([listarFechamentos({ dataInicio: inicio, dataFim: hoje }), listarRelatorios({ dataInicio: inicio, dataFim: hoje })])
      .then(([fechamentos, relatorios]) => {
        if (!ativo) return
        setFalhou(false)
        setDados({ fechamentos: fechamentos.filter((f) => f.turno === 'noite'), relatorios: relatorios.filter((r) => r.turno === 'noite') })
      })
      .catch(() => ativo && !automatica && setFalhou(true))
    listarRascunhosAbertos().then((l) => ativo && setRascunhos(l))
    return () => {
      ativo = false
    }
  }, [hoje, tentativa, versaoAuto])

  const fechamentoHoje = dados?.fechamentos.find((f) => f.data === hoje)
  const relatorioHoje = dados?.relatorios.find((r) => r.data === hoje)
  // Pendências de ontem só quando o turno da noite já está sendo usado (teve alguma noite antes).
  const usaNoite = Boolean(dados && dados.fechamentos.some((f) => f.data < hoje))
  const fechamentoOntem = dados?.fechamentos.find((f) => f.data === ontem)
  const relatorioOntem = dados?.relatorios.find((r) => r.data === ontem)
  const pendencias: { texto: string; link: string; acao: string }[] = []
  if (usaNoite && !fechamentoOntem) {
    pendencias.push({ texto: `Ontem (${formatarDiaMes(ontem)}) à noite ficou sem fechamento.`, link: `/novo?data=${ontem}&turno=noite`, acao: 'Lançar' })
  }
  if (usaNoite && fechamentoOntem && !relatorioOntem) {
    pendencias.push({ texto: `Ontem (${formatarDiaMes(ontem)}) à noite ficou sem relatório.`, link: `/relatorios/novo?data=${ontem}&turno=noite`, acao: 'Criar' })
  }
  const ultimas = (dados?.fechamentos ?? []).filter((f) => f.data < hoje).slice(0, 7)

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-3 pb-24">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-gray-50">{saudacao()}!</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {madrugada ? `Noite de ${diaDaSemana(hoje)}` : diaDaSemana(hoje).charAt(0).toUpperCase() + diaDaSemana(hoje).slice(1)}, {formatarDataBr(hoje)}
        </p>
      </header>

      {falhou && (
        <CaixaErro
          onTentarDeNovo={() => {
            setFalhou(false)
            setTentativa((t) => t + 1)
          }}
        >
          Não consegui carregar os dados agora (sem internet?). Os botões abaixo continuam funcionando.
        </CaixaErro>
      )}

      <h2 className="titulo-bloco px-1 pt-1 flex items-center gap-1.5">
        <Moon size={13} aria-hidden /> {madrugada ? `Noite de ${formatarDiaMes(hoje)}` : 'Hoje à noite'}
      </h2>
      <CartoesTurno
        turno="noite"
        dia={hoje}
        fechamento={fechamentoHoje}
        relatorio={relatorioHoje}
        rascunhos={rascunhos}
        carregando={!dados}
        falhou={falhou}
      />

      {pendencias.length > 0 && (
        <section className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 p-4 space-y-2">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-900 dark:text-amber-200">
            <AlertCircle size={15} /> Precisa de atenção
          </p>
          <ul className="space-y-2">
            {pendencias.map((p) => (
              <li key={p.texto} className="flex items-center justify-between gap-3 text-sm text-amber-900 dark:text-amber-200">
                <span>{p.texto}</span>
                <Link to={p.link} className="shrink-0 rounded-lg bg-white/80 dark:bg-gray-900/60 px-2.5 py-1 text-xs font-semibold">
                  {p.acao}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Link to="/ajuda" className="cartao p-4 flex items-center gap-3">
        <IconeBloco icone={CircleHelp} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Como usar o sistema</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">Passo a passo do fechamento e do relatório da noite.</p>
        </div>
        <ChevronRight size={18} className="text-gray-500 dark:text-gray-400 shrink-0" />
      </Link>

      {ultimas.length > 0 && (
        <>
          <h2 className="titulo-bloco px-1 pt-3">Últimas noites</h2>
          <section className="cartao divide-y divide-gray-100 dark:divide-gray-800">
            {ultimas.map((f) => {
              const vendas = totalVendasDoDia(f)
              return (
                <Link key={f.id} to={`/fechamento/${f.id}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {formatarDataBr(f.data)} <span className="font-normal text-gray-500 dark:text-gray-400">{diaDaSemana(f.data)}</span>
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                      {vendas !== null ? `Vendas ${formatarMoeda(vendas)}` : `Caixa ${formatarMoeda(f.resultado.totalCaixa)}`}
                    </p>
                  </div>
                  <span className={`shrink-0 text-[10px] font-semibold rounded-full border px-2 py-0.5 ${STATUS_COLOR[f.resultado.status]}`}>
                    {STATUS_LABEL[f.resultado.status]}
                  </span>
                </Link>
              )
            })}
          </section>
        </>
      )}
    </div>
  )
}
