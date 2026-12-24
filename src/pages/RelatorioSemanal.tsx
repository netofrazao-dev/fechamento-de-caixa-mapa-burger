import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, FileDown, FileText, Share2 } from 'lucide-react'
import AbasResumo from '../components/AbasResumo'
import GraficoVendasDia, { type DiaGrafico } from '../components/GraficoVendasDia'
import GraficoSobraFalta from '../components/graficos/GraficoSobraFalta'
import BarrasHorizontais from '../components/graficos/BarrasHorizontais'
import RetiradasCaixa from '../components/RetiradasCaixa'
import PainelDiasSemFechamento from '../components/PainelDiasSemFechamento'
import { listarDiasLojaFechada, semDiasFechados, type DiaLojaFechada } from '../lib/lojaFechadaService'
import { retiradasDoPeriodo } from '../lib/sangrias'
import BarraResultados from '../components/graficos/BarraResultados'
import { CaixaErro } from '../components/Avisos'
import { listarFechamentos } from '../lib/fechamentoService'
import { listarRelatorios } from '../lib/relatorioService'
import { listarValesDoMes } from '../lib/valeService'
import { agregarVendasPorPrato, comMarmitasDoRelatorio, formatarMoeda } from '../lib/calculations'
import { formasDePagamento, notaDinheiroGaveta, resumoDoMes, statusPorDiferenca, vendasDoPeriodo, relatorioPrincipalPorDia } from '../lib/relatorioResumo'
import { variacao, type Variacao } from '../lib/comparacao'
import { compararSemanas, diasDaSemana, fimDaSemana, fraseComparacaoSemana, rotuloSemana, semanaDe, somarSemanas } from '../lib/semana'
import { carregarPdf } from '../lib/pdfSobDemanda'
import { podeCompartilharArquivos } from '../lib/arquivos'
import { mensagemErro } from '../lib/erros'
import { useAtualizacaoAutomatica, veioDaAtualizacao } from '../lib/useAtualizarAoVoltar'
import { somarValores } from '../lib/vales'
import { diaDaSemana, formatarDiaMes } from '../lib/datas'
import { hojeDaLoja, parametroTurno } from '../lib/turno'
import type { Fechamento, RelatorioDiario } from '../types/fechamento'
import type { LinhaRelatorioMensal } from '../lib/pdf'

interface Dados {
  inicio: string
  fechamentos: Fechamento[]
  anterior: Fechamento[]
  relatorios: RelatorioDiario[]
  totalVales: number | null
  fechados: DiaLojaFechada[]
}

function Selo({ v, menorEhMelhor }: { v: Variacao; menorEhMelhor?: boolean }) {
  if (v.sentido === 'sem-base') return <span className="text-[11px] text-gray-400">sem base</span>
  if (v.sentido === 'igual') return <span className="text-[11px] text-gray-500">= igual</span>
  const bom = menorEhMelhor ? v.sentido === 'caiu' : v.sentido === 'subiu'
  return (
    <span className={`text-[11px] font-semibold ${bom ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
      {v.sentido === 'subiu' ? '▲' : '▼'} {v.texto}
    </span>
  )
}

const caixa = 'rounded-2xl bg-white dark:bg-gray-900 shadow-sm'

export default function RelatorioSemanal() {
  const [params, setParams] = useSearchParams()
  const hoje = hojeDaLoja()
  const inicio = semanaDe(params.get('inicio'), hoje)
  const fim = fimDaSemana(inicio)
  const inicioAnt = somarSemanas(inicio, -1)

  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState<{ inicio: string; mensagem: string } | null>(null)
  // Muda quando a pessoa toca em "Tentar de novo" (busca outra vez).
  const [tentativa, setTentativa] = useState(0)
  const [erroPdf, setErroPdf] = useState<string | null>(null)
  // Atualiza sozinho ao voltar para a tela (o que foi feito no outro aparelho aparece).
  const versaoAuto = useAtualizacaoAutomatica()
  const vistaAuto = useRef(versaoAuto)

  useEffect(() => {
    let ativo = true
    // Atualização automática que falhar não mexe na tela (nem troca dados por listas vazias).
    const automatica = veioDaAtualizacao(vistaAuto, versaoAuto)
    const extra = <T,>(p: Promise<T>, padrao: T): Promise<T> => (automatica ? p : p.catch(() => padrao))
    const meses = Array.from(new Set([inicio.slice(0, 7), fim.slice(0, 7)]))
    Promise.all([
      listarFechamentos({ dataInicio: inicio, dataFim: fim }),
      extra(listarFechamentos({ dataInicio: inicioAnt, dataFim: fimDaSemana(inicioAnt) }), [] as Fechamento[]),
      // Relatórios desta semana e da anterior (as marmitas são contadas neles).
      extra(listarRelatorios({ dataInicio: inicioAnt, dataFim: fim }), [] as RelatorioDiario[]),
      extra<number | null>(
        Promise.all(meses.map((m) => listarValesDoMes(m))).then((l) =>
          somarValores(l.flat().filter((v) => !v.excluidoEm && v.data >= inicio && v.data <= fim).map((v) => v.valor)),
        ),
        null,
      ),
      // Dias de loja fechada (folga, feriado): não contam como "sem fechamento".
      extra(listarDiasLojaFechada(inicio, fim), [] as DiaLojaFechada[]),
    ])
      .then(([fechamentos, anterior, relatoriosDuasSemanas, totalVales, fechados]) => {
        if (!ativo) return
        const relatorios = relatoriosDuasSemanas.filter((r) => r.data >= inicio && r.data <= fim)
        // Marmitas contam pelo relatório do dia (dias antigos: pelo fechamento).
        setDados({
          inicio,
          fechamentos: comMarmitasDoRelatorio(fechamentos, relatorios),
          anterior: comMarmitasDoRelatorio(anterior, relatoriosDuasSemanas),
          relatorios,
          totalVales,
          fechados,
        })
      })
      .catch((e) => ativo && !automatica && setErro({ inicio, mensagem: mensagemErro(e, 'Erro ao carregar a semana.') }))
    return () => {
      ativo = false
    }
  }, [inicio, fim, inicioAnt, tentativa, versaoAuto])

  const atual = dados?.inicio === inicio ? dados : null
  const erroAtual = erro?.inicio === inicio ? erro.mensagem : null
  const retiradas = useMemo(
    () => (atual ? retiradasDoPeriodo({ relatorios: atual.relatorios, fechamentos: atual.fechamentos, totalVales: atual.totalVales }) : null),
    [atual],
  )

  const linhas = useMemo<(LinhaRelatorioMensal & { id: string })[]>(() => {
    const porDia = new Map<string, Fechamento[]>()
    for (const f of atual?.fechamentos ?? []) porDia.set(f.data, [...(porDia.get(f.data) ?? []), f])
    return [...porDia.entries()]
      .map(([data, fs]) => ({
        data,
        id: fs[0].id,
        manha: fs.find((f) => f.turno === 'manha'),
        noite: fs.find((f) => f.turno === 'noite'),
        totalCaixaDia: somarValores(fs.map((f) => f.resultado.totalCaixa)),
        totalSistemaDia: somarValores(fs.map((f) => f.resultado.totalSistema)),
        diferencaFinalDia: somarValores(fs.map((f) => f.resultado.diferencaFinal)),
      }))
      .sort((a, b) => a.data.localeCompare(b.data))
  }, [atual])

  const dias = diasDaSemana(inicio)
  const porData = new Map(linhas.map((l) => [l.data, l]))
  const diasGrafico: DiaGrafico[] = dias.map((d) => {
    const l = porData.get(d)
    return {
      data: d,
      vendas: l ? l.totalCaixaDia : d <= hoje ? null : 0,
      diferenca: l?.diferencaFinalDia,
      status: l ? statusPorDiferenca(l.diferencaFinalDia) : undefined,
    }
  })
  const semFechamento = semDiasFechados(
    dias.filter((d) => d <= hoje && !porData.has(d)),
    atual?.fechados ?? [],
  )
  const vendasPorPrato = agregarVendasPorPrato(atual?.fechamentos ?? [])
  const totalMarmitas = vendasPorPrato.reduce((a, [, q]) => a + q, 0)
  const total = somarValores(linhas.map((l) => l.totalCaixaDia))
  const diferenca = somarValores(linhas.map((l) => l.diferencaFinalDia))
  const contagem = {
    fechou: linhas.filter((l) => statusPorDiferenca(l.diferencaFinalDia) === 'fechou').length,
    sobrou: linhas.filter((l) => statusPorDiferenca(l.diferencaFinalDia) === 'sobrou').length,
    faltou: linhas.filter((l) => statusPorDiferenca(l.diferencaFinalDia) === 'faltou').length,
  }
  const mediaDia = linhas.length ? Math.round((total / linhas.length) * 100) / 100 : 0
  const vendas = vendasDoPeriodo(atual?.fechamentos ?? [])
  const comparacao = atual ? compararSemanas({ inicio, fechamentos: atual.fechamentos, fechamentosAnterior: atual.anterior, hoje }) : null
  // Marmitas eram da manhã: só aparecem quando uma das semanas teve.
  const comMarmitas = Boolean(comparacao && comparacao.atual.marmitas + comparacao.anterior.marmitas > 0)
  // Relatório de cada dia na tabela: o da manhã (sem ele, o da noite).
  const relatorioPorData = relatorioPrincipalPorDia(atual?.relatorios ?? [])

  function trocar(novo: string) {
    setParams({ inicio: novo }, { replace: true })
  }

  async function exportarPdf(compartilhar = false) {
    setErroPdf(null)
    try {
      const pdf = await carregarPdf()
      await pdf.gerarPdfSemanal({
        inicio,
        fim,
        linhas,
        vendasPorPrato,
        diasSemFechamento: semFechamento,
        diasLojaFechada: (atual?.fechados ?? []).map((f) => f.data),
        totalVales: atual?.totalVales ?? null,
        retiradas,
        compartilhar,
        grafico: {
          dias: diasGrafico,
          mediaAtual: mediaDia,
          mediaAnterior: comparacao?.mediaDiaAnteriorInteira || null,
          rotuloAnterior: 'semana passada',
          rotuloMedia: 'Média da semana',
        },
        comparacao:
          comparacao && comparacao.anterior.vendas > 0
            ? {
                titulo: 'Comparado com a semana passada',
                frase: fraseComparacaoSemana(comparacao),
                linhas: [
                  ['Total do caixa', formatarMoeda(comparacao.atual.vendas), formatarMoeda(comparacao.anterior.vendas), variacao(comparacao.atual.vendas, comparacao.anterior.vendas).texto],
                  ['Média por dia', formatarMoeda(comparacao.atual.mediaDia), formatarMoeda(comparacao.anterior.mediaDia), variacao(comparacao.atual.mediaDia, comparacao.anterior.mediaDia).texto],
                  ['Diferença (sobra/falta)', formatarMoeda(comparacao.atual.diferenca), formatarMoeda(comparacao.anterior.diferenca), ''],
                  ['Dias que faltou', String(comparacao.atual.diasFaltou), String(comparacao.anterior.diasFaltou), variacao(comparacao.atual.diasFaltou, comparacao.anterior.diasFaltou).texto],
                  ...(comMarmitas
                    ? [['Marmitas vendidas', String(comparacao.atual.marmitas), String(comparacao.anterior.marmitas), variacao(comparacao.atual.marmitas, comparacao.anterior.marmitas).texto] as [string, string, string, string]]
                    : []),
                ],
              }
            : null,
      })
    } catch (e) {
      setErroPdf(mensagemErro(e, 'Não consegui gerar o PDF.'))
    }
  }

  const podeCompartilhar = podeCompartilharArquivos()
  const frases = resumoDoMes({ dias: linhas, diasSemFechamento: semFechamento.length, totalMarmitas, periodo: 'a semana' })

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-3 pb-24">
      <AbasResumo />
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-gray-50">Relatório da semana</h1>
        <div className="flex gap-2">
          {podeCompartilhar && (
            <button type="button" disabled={!linhas.length} onClick={() => exportarPdf(true)} className="flex items-center gap-1.5 rounded-xl bg-green-600 px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-40">
              <Share2 size={16} /> Enviar
            </button>
          )}
          <button type="button" disabled={!linhas.length} onClick={() => exportarPdf()} className="flex items-center gap-1.5 rounded-xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-40">
            <FileDown size={16} /> PDF
          </button>
        </div>
      </header>

      <section className={`${caixa} p-3 flex items-center gap-2`}>
        <button type="button" onClick={() => trocar(somarSemanas(inicio, -1))} className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Semana anterior">
          <ChevronLeft size={18} />
        </button>
        <div className="flex-1 text-center">
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{rotuloSemana(inicio)}</p>
          <p className="text-xs text-gray-400">segunda a domingo{inicio <= hoje && hoje <= fim ? ' · semana atual' : ''}</p>
        </div>
        <button
          type="button"
          onClick={() => trocar(somarSemanas(inicio, 1))}
          disabled={somarSemanas(inicio, 1) > hoje}
          className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30"
          aria-label="Próxima semana"
        >
          <ChevronRight size={18} />
        </button>
      </section>

      {erroAtual && (
        <CaixaErro
          onTentarDeNovo={() => {
            setErro(null)
            setTentativa((t) => t + 1)
          }}
        >
          {erroAtual}
        </CaixaErro>
      )}
      {erroPdf && <CaixaErro>{erroPdf}</CaixaErro>}
      {!atual && !erroAtual && <p className="text-sm text-gray-400">Carregando...</p>}

      {atual && (
        <>
          <section className="cartao-destaque p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-white/70">Total de vendas</p>
                <p className="text-xl font-bold tabular-nums">{vendas.diasCom > 0 ? formatarMoeda(vendas.total) : '—'}</p>
              </div>
              <div>
                <p className="text-xs text-white/70">Sobra/falta da semana</p>
                <p className="text-xl font-bold tabular-nums">{formatarMoeda(diferenca)}</p>
              </div>
              <div>
                <p className="text-xs text-white/70">Total do caixa</p>
                <p className="font-semibold tabular-nums">{formatarMoeda(total)}</p>
              </div>
              <div>
                <p className="text-xs text-white/70">{totalMarmitas > 0 ? 'Marmitas vendidas' : 'Média por dia'}</p>
                <p className="font-semibold tabular-nums">{totalMarmitas > 0 ? totalMarmitas : formatarMoeda(mediaDia)}</p>
              </div>
            </div>
            <p className="text-xs text-white/70">
              {linhas.length} de 7 dia(s) com fechamento{totalMarmitas > 0 ? ` · média ${formatarMoeda(mediaDia)} por dia` : ''}
              {atual.totalVales ? ` · vales ${formatarMoeda(atual.totalVales)}` : ''}
            </p>
            {vendas.diasSem > 0 && (
              <p className="text-xs text-white/70">
                {vendas.diasCom === 0
                  ? 'Total de vendas: preencha o "Total de vendas" do LC no fechamento (dias antigos não têm).'
                  : `Total de vendas sem ${vendas.diasSem} dia(s) antigo(s), que não têm o "Total de vendas" do LC.`}
              </p>
            )}
          </section>

          {linhas.length === 0 && <p className="text-sm text-gray-400">Nenhum fechamento nesta semana.</p>}

          {linhas.length > 0 && (
            <>
              <section className={`${caixa} p-4 space-y-2`}>
                <h2 className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">Resumo</h2>
                <ul className="space-y-1.5 text-sm text-gray-700 dark:text-gray-300 list-disc pl-5">
                  {frases.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </section>

              {comparacao && (
                <section className={`${caixa} p-4 space-y-3`}>
                  <div>
                    <h2 className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">Comparado com a semana passada</h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{fraseComparacaoSemana(comparacao)}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { r: 'Total do caixa', a: formatarMoeda(comparacao.atual.vendas), b: formatarMoeda(comparacao.anterior.vendas), v: variacao(comparacao.atual.vendas, comparacao.anterior.vendas) },
                      { r: 'Média por dia', a: formatarMoeda(comparacao.atual.mediaDia), b: formatarMoeda(comparacao.anterior.mediaDia), v: variacao(comparacao.atual.mediaDia, comparacao.anterior.mediaDia) },
                      ...(comMarmitas
                        ? [{ r: 'Marmitas', a: String(comparacao.atual.marmitas), b: String(comparacao.anterior.marmitas), v: variacao(comparacao.atual.marmitas, comparacao.anterior.marmitas) }]
                        : []),
                      { r: 'Dias que faltou', a: String(comparacao.atual.diasFaltou), b: String(comparacao.anterior.diasFaltou), v: variacao(comparacao.atual.diasFaltou, comparacao.anterior.diasFaltou), menor: true },
                    ].map((k) => (
                      <div key={k.r} className="rounded-xl bg-gray-50 dark:bg-gray-800 p-3">
                        <p className="text-[11px] text-gray-500 dark:text-gray-400">{k.r}</p>
                        <p className="font-semibold tabular-nums text-gray-900 dark:text-gray-100">{k.a}</p>
                        <p className="text-[11px] text-gray-400 tabular-nums">antes {k.b}</p>
                        <Selo v={k.v} menorEhMelhor={k.menor} />
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className={`${caixa} p-4 space-y-2`}>
                <h2 className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">Total do caixa por dia</h2>
                <GraficoVendasDia
                  dias={diasGrafico}
                  mediaAtual={mediaDia}
                  mediaAnterior={comparacao?.mediaDiaAnteriorInteira || null}
                  rotuloAnterior="da semana passada"
                  rotuloMedia="Média da semana"
                />
              </section>

              <section className={`${caixa} p-4 space-y-3`}>
                <h2 className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">Como o caixa fechou</h2>
                <BarraResultados {...contagem} />
                <GraficoSobraFalta dias={diasGrafico.map((d) => ({ data: d.data, diferenca: porData.has(d.data) ? (d.diferenca ?? null) : null }))} />
              </section>

              <section className={`${caixa} p-4 space-y-3`}>
                <h2 className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">Formas de pagamento</h2>
                <BarrasHorizontais itens={formasDePagamento(atual.fechamentos)} porcentagem total rotuloTotal="Total do caixa" descricao="Total do caixa da semana por forma de pagamento" />
                {notaDinheiroGaveta(atual.fechamentos) && <p className="text-[11px] text-gray-500 dark:text-gray-400">{notaDinheiroGaveta(atual.fechamentos)}</p>}
              </section>

              {retiradas && <RetiradasCaixa retiradas={retiradas} periodo="semana" />}

              {vendasPorPrato.length > 0 && (
                <section className={`${caixa} p-4 space-y-3`}>
                  <h2 className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">Marmitas por prato</h2>
                  <BarrasHorizontais
                    itens={vendasPorPrato.map(([prato, q]) => ({ rotulo: prato, valor: q }))}
                    formato="numero"
                    porcentagem
                    total
                    descricao="Marmitas vendidas na semana por prato"
                  />
                </section>
              )}
            </>
          )}

          <PainelDiasSemFechamento
            semFechamento={semFechamento}
            fechados={atual.fechados}
            contexto="nesta semana"
            onMudou={() => setTentativa((t) => t + 1)}
          />

          {linhas.length > 0 && (
            <div className={`${caixa} overflow-hidden`}>
              <table className="w-full text-sm">
                <caption className="sr-only">Fechamentos da semana por dia</caption>
                <thead className="bg-gray-50 dark:bg-gray-800 text-gray-500 dark:text-gray-400 text-[11px] uppercase">
                  <tr>
                    <th scope="col" className="text-left px-3 py-2">Dia</th>
                    <th scope="col" className="text-right px-3 py-2">Caixa</th>
                    <th scope="col" className="text-right px-3 py-2">Diferença</th>
                    <th scope="col" className="px-2 py-2"><span className="sr-only">Relatório</span></th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => {
                    const st = statusPorDiferenca(l.diferencaFinalDia)
                    const rel = relatorioPorData.get(l.data)
                    return (
                      <tr key={l.data} className="border-t border-gray-100 dark:border-gray-800">
                        <td className="px-3 py-2.5">
                          <Link to={`/fechamento/${l.id}`} className="font-medium">
                            {diaDaSemana(l.data).slice(0, 3)} {formatarDiaMes(l.data)}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatarMoeda(l.totalCaixaDia)}</td>
                        <td className={`px-3 py-2.5 text-right tabular-nums font-medium ${st === 'fechou' ? 'text-green-700 dark:text-green-400' : st === 'sobrou' ? 'text-blue-600 dark:text-blue-400' : 'text-red-600 dark:text-red-400'}`}>
                          {formatarMoeda(l.diferencaFinalDia)}
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <Link
                            to={rel ? `/relatorios/${rel.id}` : `/relatorios/novo?data=${l.data}${parametroTurno(l.noite ? 'noite' : 'manha')}`}
                            className={`inline-block p-1 ${rel ? 'text-gray-900 dark:text-gray-100' : 'text-gray-300 dark:text-gray-600'}`}
                            aria-label={rel ? 'Ver relatório do dia' : 'Criar relatório do dia'}
                          >
                            <FileText size={16} />
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot className="bg-gray-50 dark:bg-gray-800 font-semibold border-t border-gray-200 dark:border-gray-700">
                  <tr>
                    <td className="px-3 py-2">Total</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatarMoeda(total)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatarMoeda(diferenca)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
