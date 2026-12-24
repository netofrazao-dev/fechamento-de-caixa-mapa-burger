import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarDays, CalendarSearch, ChartColumn, FileDown, FileText, PieChart, Scale, Share2, TrendingUp, UtensilsCrossed } from 'lucide-react'
import { podeCompartilharArquivos } from '../lib/arquivos'
import { formatarMoeda } from '../lib/calculations'
import type { MetricasMes } from '../lib/comparacao'
import { diaDaSemana, formatarDiaMes } from '../lib/datas'
import { mensagemErro } from '../lib/erros'
import { ABAS_RESUMOS } from '../lib/navegacao'
import type { gerarPdfMensal } from '../lib/pdf'
import { COR_DIFERENCA, formasDePagamento, notaDinheiroGaveta, relatorioPrincipalPorDia, statusPorDiferenca } from '../lib/relatorioResumo'
import { buscarPeriodo, fraseDosResultados, linhasDaComparacao, resumirPeriodo, type DadosDoPeriodo, type LinhaComparacao, type Periodo, type ResumoDoPeriodo } from '../lib/resumoPeriodo'
import { plural } from '../lib/texto'
import { hojeDaLoja, parametroTurno } from '../lib/turno'
import { useDados } from '../lib/useDados'
import type { RelatorioDiario } from '../types/fechamento'
import { CaixaErro } from './Avisos'
import { DiasLojaFechada, DiasSemFechamento } from './DiasDaLoja'
import BarraResultados from './graficos/BarraResultados'
import BarrasHorizontais from './graficos/BarrasHorizontais'
import GraficoSobraFalta from './graficos/GraficoSobraFalta'
import GraficoVendasDia from './graficos/GraficoVendasDia'
import ResumoPorPessoa from './ResumoPorPessoa'
import RetiradasCaixa from './RetiradasCaixa'
import { Abas, Bloco, CabecalhoPagina, Carregando, NumeroDestaque, Pagina, Vazio } from './ui'

/** Tudo o que os PDFs do mês e da semana têm em comum. */
export type DadosDoPdf = Omit<Parameters<typeof gerarPdfMensal>[0], 'mes' | 'periodo'>

interface Comparacao {
  atual: MetricasMes
  anterior: MetricasMes
  /** Média por dia do período anterior inteiro (linha no gráfico). */
  mediaAnterior: number
  frase: string
}

interface Props {
  titulo: string
  /** Endereço desta tela (aba acesa). */
  rota: string
  periodo: Periodo
  antes: Periodo
  /** Setas para trocar de mês ou de semana. */
  seletor: ReactNode
  /** Botão de quando o período está vazio (ex.: dia 1º, antes de fechar): "Ver dezembro". */
  verAnterior: { para: string; texto: string }
  textos: {
    /** Fim das frases: "em dezembro", "nesta semana". */
    contexto: string
    /** "no mês", "na semana". */
    no: string
    media: string
    /** "novembro", "a semana passada". */
    anterior: string
    /** "de novembro", "da semana passada". */
    daAnterior: string
    /** Nome da linha da média anterior no gráfico do PDF. */
    anteriorNoPdf: string
  }
  comparar: (d: DadosDoPeriodo) => Comparacao
  gerarPdf: (dados: DadosDoPdf) => Promise<unknown>
}

/** Resumo do mês ou da semana: totais, comparação, gráficos e noite por noite. */
export default function ResumoPeriodo({ titulo, rota, periodo, antes, seletor, verAnterior, textos, comparar, gerarPdf }: Props) {
  const hoje = hojeDaLoja()
  const { inicio, fim } = periodo
  const { dados, erro, carregando, recarregar } = useDados(`resumo|${inicio}|${fim}`, (automatica) => buscarPeriodo(periodo, antes, automatica), {
    erro: 'Não consegui carregar o resumo.',
  })
  const r = useMemo(() => dados && resumirPeriodo(dados, { inicio, fim }, hoje), [dados, inicio, fim, hoje])
  const comparacao = dados && comparar(dados)
  const [erroPdf, setErroPdf] = useState<string | null>(null)

  async function exportar(compartilhar: boolean) {
    if (!dados || !r || !comparacao) return
    setErroPdf(null)
    try {
      await gerarPdf({
        compartilhar,
        linhas: r.linhas,
        vendasPorPrato: r.vendasPorPrato,
        diasSemFechamento: r.semFechamento,
        diasLojaFechada: dados.fechados.map((f) => f.data),
        totalVales: dados.totalVales,
        retiradas: r.retiradas,
        porPessoa: r.porPessoa,
        grafico: { dias: r.dias, mediaAtual: r.mediaDia, mediaAnterior: comparacao.mediaAnterior || null, rotuloAnterior: textos.anteriorNoPdf, rotuloMedia: textos.media },
        comparacao:
          comparacao.anterior.vendas > 0
            ? {
                titulo: `Comparado com ${textos.anterior}`,
                frase: comparacao.frase,
                linhas: linhasDaComparacao(comparacao.atual, comparacao.anterior).map((l) => [l.nome, l.agora, l.antes, l.mudou?.texto ?? '']),
              }
            : null,
      })
    } catch (e) {
      setErroPdf(mensagemErro(e, 'Não consegui gerar o PDF.'))
    }
  }

  const vazio = !r || r.linhas.length === 0
  return (
    <Pagina larga>
      <CabecalhoPagina
        titulo={titulo}
        acao={
          <div className="flex gap-2">
            {podeCompartilharArquivos() && (
              <button type="button" disabled={vazio} onClick={() => void exportar(true)} className="botao-secundario flex min-h-10 items-center gap-1.5 bg-white px-3.5 text-sm shadow-sm dark:bg-gray-900">
                <Share2 size={16} aria-hidden /> Enviar
              </button>
            )}
            <button type="button" disabled={vazio} onClick={() => void exportar(false)} className="botao-primario flex min-h-10 items-center gap-1.5 px-3.5 text-sm">
              <FileDown size={16} aria-hidden /> PDF
            </button>
          </div>
        }
      />
      <div className="space-y-3 lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-center lg:gap-4 lg:space-y-0">
        <Abas rotulo="Resumo por semana ou por mês" abas={ABAS_RESUMOS} atual={rota} />
        {seletor}
      </div>

      {erro && <CaixaErro onTentarDeNovo={recarregar}>{erro}</CaixaErro>}
      {erroPdf && <CaixaErro>{erroPdf}</CaixaErro>}
      {carregando && <Carregando destaque linhas={5} />}
      {dados && r && comparacao && (
        <>
          {r.linhas.length === 0 ? (
            <Vazio
              icone={CalendarSearch}
              titulo={`Nenhum fechamento ${textos.contexto}`}
              acao={
                <Link to={verAnterior.para} replace className="botao-secundario inline-block px-5 py-3 text-sm">
                  {verAnterior.texto}
                </Link>
              }
            >
              Use as setas para ver outro período.
            </Vazio>
          ) : (
            <Totais r={r} vales={dados.totalVales} mes={inicio.slice(0, 7)} />
          )}
          <div className="space-y-3 lg:columns-2 lg:gap-4 lg:space-y-0 lg:[&>*]:mb-4 lg:[&>*]:break-inside-avoid">
            <DiasSemFechamento dias={r.semFechamento} contexto={textos.contexto} onMudou={recarregar} />
            {r.linhas.length > 0 && (
              <>
                <Comparado {...comparacao} nome={textos.anterior} />
                <Bloco icone={ChartColumn} titulo="Total do caixa por dia">
                  <GraficoVendasDia
                    dias={r.dias}
                    mediaAtual={r.mediaDia}
                    mediaAnterior={comparacao.mediaAnterior || null}
                    rotuloAnterior={textos.daAnterior}
                    rotuloMedia={textos.media}
                  />
                  <MaiorEMenor r={r} />
                </Bloco>
                <Bloco icone={Scale} titulo="Como o caixa fechou">
                  <BarraResultados {...r.contagem} />
                  <GraficoSobraFalta dias={r.dias.map((d) => ({ data: d.data, diferenca: d.diferenca ?? null }))} />
                </Bloco>
                <ResumoPorPessoa pessoas={r.porPessoa} inicio={inicio} fim={fim} />
                <Bloco icone={PieChart} titulo="Formas de pagamento">
                  <BarrasHorizontais itens={formasDePagamento(dados.fechamentos)} porcentagem total rotuloTotal="Total do caixa" descricao={`Total do caixa ${textos.no} por forma de pagamento`} />
                  <p className="text-xs text-gray-600 dark:text-gray-300">{notaDinheiroGaveta(dados.fechamentos)}</p>
                </Bloco>
                <RetiradasCaixa retiradas={r.retiradas} no={textos.no} />
                {r.vendasPorPrato.length > 0 && (
                  <Bloco icone={UtensilsCrossed} titulo="Pratos mais vendidos" recolhe>
                    <BarrasHorizontais itens={r.vendasPorPrato.map(([rotulo, valor]) => ({ rotulo, valor }))} formato="numero" porcentagem total descricao={`Marmitas vendidas ${textos.no} por prato`} />
                  </Bloco>
                )}
                <DiaADia r={r} relatorios={dados.relatorios} />
              </>
            )}
            <DiasLojaFechada dias={dados.fechados} onMudou={recarregar} />
          </div>
        </>
      )}
    </Pagina>
  )
}

/** Os números do período, no cartão escuro do alto. */
function Totais({ r, vales, mes }: { r: ResumoDoPeriodo; vales: number | null; mes: string }) {
  return (
    <section aria-label="Totais" className="cartao-destaque space-y-3.5 p-4 lg:p-5">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 lg:flex lg:flex-wrap lg:items-end lg:gap-x-12">
        <div className="col-span-2">
          <NumeroDestaque grande rotulo="Total de vendas" valor={r.vendas.diasCom > 0 ? formatarMoeda(r.vendas.total) : '—'} />
        </div>
        <NumeroDestaque rotulo="Total do caixa" valor={formatarMoeda(r.caixa)} />
        <NumeroDestaque rotulo="Média por dia" valor={formatarMoeda(r.mediaDia)} />
        <NumeroDestaque rotulo="Sobras e faltas somadas" valor={formatarMoeda(r.diferenca)} />
        {r.marmitas > 0 && <NumeroDestaque rotulo="Marmitas vendidas" valor={r.marmitas} />}
        {vales !== null && (
          <Link to={`/vales?mes=${mes}`} className="-m-1.5 rounded-lg p-1.5 hover:bg-white/10">
            <NumeroDestaque rotulo="Vales ›" valor={formatarMoeda(vales)} />
          </Link>
        )}
      </div>
      <p className="border-t border-white/15 pt-3 text-sm text-white/85">{fraseDosResultados(r.contagem)}</p>
      {r.vendas.diasSem > 0 && (
        <p className="text-xs text-white/75">
          {r.vendas.diasCom === 0
            ? 'Total de vendas: preencha o "Total de vendas" do LC no fechamento (dias antigos não têm).'
            : `O total de vendas não conta ${plural(r.vendas.diasSem, 'dia antigo', 'dias antigos')}, sem o "Total de vendas" do LC.`}
        </p>
      )}
    </section>
  )
}

function MaiorEMenor({ r: { linhas } }: { r: ResumoDoPeriodo }) {
  if (linhas.length < 2) return null
  const ordem = [...linhas].sort((a, b) => b.totalCaixaDia - a.totalCaixaDia)
  const dia = (l: (typeof linhas)[number]) => `${diaDaSemana(l.data).slice(0, 3)} ${formatarDiaMes(l.data)} (${formatarMoeda(l.totalCaixaDia)})`
  return (
    <p className="text-xs text-gray-600 dark:text-gray-300">
      Maior: {dia(ordem[0])}. Menor: {dia(ordem[ordem.length - 1])}.
    </p>
  )
}

function Comparado({ atual, anterior, frase, nome }: Comparacao & { nome: string }) {
  return (
    <Bloco icone={TrendingUp} titulo={`Comparado com ${nome}`}>
      <p className="text-sm text-gray-700 dark:text-gray-200">{frase}</p>
      {anterior.vendas > 0 && (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {linhasDaComparacao(atual, anterior).map((l) => (
            <li key={l.nome} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="text-xs text-gray-600 dark:text-gray-300">{l.nome}</p>
                <p className="font-bold text-gray-900 dark:text-gray-50">{l.agora}</p>
              </div>
              <div className="shrink-0 text-right">
                <Mudanca linha={l} />
                <p className="text-xs text-gray-600 dark:text-gray-300">antes {l.antes}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Bloco>
  )
}

/** Verde quando a mudança é boa, vermelho quando é ruim. */
function Mudanca({ linha: { mudou, menorEhMelhor } }: { linha: LinhaComparacao }) {
  if (!mudou || mudou.sentido === 'sem-base') return null
  if (mudou.sentido === 'igual') return <p className="text-sm font-semibold text-gray-600 dark:text-gray-300">igual</p>
  const subiu = mudou.sentido === 'subiu'
  return (
    <p className={`text-sm font-bold ${subiu === Boolean(menorEhMelhor) ? COR_DIFERENCA.faltou : COR_DIFERENCA.fechou}`}>
      {subiu ? '▲' : '▼'} {mudou.texto}
    </p>
  )
}

/** Uma linha por dia, com o total no fim. A linha abre o fechamento; a folha, o relatório. */
function DiaADia({ r, relatorios }: { r: ResumoDoPeriodo; relatorios: RelatorioDiario[] }) {
  const navigate = useNavigate()
  const doDia = relatorioPrincipalPorDia(relatorios)
  const valor = 'py-2.5 pl-3 text-right tabular-nums whitespace-nowrap'
  const diferenca = (v: number) => <td className={`${valor} font-semibold ${COR_DIFERENCA[statusPorDiferenca(v)]}`}>{formatarMoeda(v)}</td>
  return (
    <Bloco icone={CalendarDays} titulo="Dia a dia" recolhe>
      <table className="w-full text-sm text-gray-900 dark:text-gray-100">
        <caption className="sr-only">Fechamentos por dia</caption>
        <thead className="text-xs text-gray-600 dark:text-gray-300">
          <tr>
            <th scope="col" className="pb-1.5 text-left font-semibold">
              Dia
            </th>
            <th scope="col" className="pb-1.5 pl-3 text-right font-semibold">
              Caixa
            </th>
            <th scope="col" className="hidden pb-1.5 pl-3 text-right font-semibold sm:table-cell">
              Sistema
            </th>
            <th scope="col" className="pb-1.5 pl-3 text-right font-semibold">
              Diferença
            </th>
            <th scope="col">
              <span className="sr-only">Relatório</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 border-y border-gray-200 dark:divide-gray-800 dark:border-gray-700">
          {r.linhas.map((l) => {
            const relatorio = doDia.get(l.data)
            const dia = formatarDiaMes(l.data)
            const abrir = `/fechamento/${(l.noite ?? l.manha)?.id}`
            return (
              <tr key={l.data} className="linha-toque cursor-pointer" onClick={(e) => !(e.target as Element).closest('a') && navigate(abrir)}>
                <th scope="row" className="py-2.5 text-left font-semibold whitespace-nowrap">
                  <Link to={abrir}>
                    <span className="mr-1 font-normal text-gray-600 dark:text-gray-300">{diaDaSemana(l.data).slice(0, 3)}</span>
                    {dia}
                  </Link>
                </th>
                <td className={valor}>{formatarMoeda(l.totalCaixaDia)}</td>
                <td className={`${valor} hidden sm:table-cell`}>{formatarMoeda(l.totalSistemaDia)}</td>
                {diferenca(l.diferencaFinalDia)}
                <td className="w-9 pl-1 text-right">
                  <Link
                    to={relatorio ? `/relatorios/${relatorio.id}` : `/relatorios/novo?data=${l.data}${parametroTurno(l.noite ? 'noite' : 'manha')}`}
                    className={`-my-1 inline-flex h-9 w-8 items-center justify-center rounded-lg hover:bg-gray-200/70 dark:hover:bg-gray-700 ${
                      relatorio ? 'text-gray-600 dark:text-gray-300' : 'text-amber-700 dark:text-amber-400'
                    }`}
                    aria-label={`${relatorio ? 'Ver' : 'Fazer'} relatório de ${dia}`}
                    title={`${relatorio ? 'Ver' : 'Fazer'} relatório de ${dia}`}
                  >
                    <FileText size={16} />
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot className="font-bold">
          <tr>
            <th scope="row" className="py-2.5 text-left">
              Total
            </th>
            <td className={valor}>{formatarMoeda(r.caixa)}</td>
            <td className={`${valor} hidden sm:table-cell`}>{formatarMoeda(r.sistema)}</td>
            {diferenca(r.diferenca)}
            <td />
          </tr>
        </tfoot>
      </table>
    </Bloco>
  )
}
