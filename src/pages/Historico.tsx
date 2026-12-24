import { Fragment, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChartColumn, FileText, History, Search, SearchX } from 'lucide-react'
import { CaixaErro } from '../components/Avisos'
import { DiasLojaFechada, DiasSemFechamento } from '../components/DiasDaLoja'
import BarraResultados from '../components/graficos/BarraResultados'
import GraficoSobraFalta from '../components/graficos/GraficoSobraFalta'
import GraficoVendasDia from '../components/graficos/GraficoVendasDia'
import LinhaNoite, { Folhinha } from '../components/LinhaNoite'
import { Abas, Aviso, Bloco, CabecalhoPagina, Carregando, Opcoes, Pagina, SeloManha, SeloResultado, Vazio } from '../components/ui'
import { resultadosDaBusca } from '../lib/buscaHistorico'
import { formatarMoeda } from '../lib/calculations'
import { metricasDoMes } from '../lib/comparacao'
import { datasEntre, diaAnterior, limitesDoMes, somarDias } from '../lib/datas'
import { listarFechamentos } from '../lib/fechamentoService'
import { listarDiasLojaFechada, semDiasFechados, type DiaLojaFechada } from '../lib/lojaFechadaService'
import { ABAS_HISTORICO } from '../lib/navegacao'
import { statusPorDiferenca } from '../lib/relatorioResumo'
import { listarRelatorios } from '../lib/relatorioService'
import { fraseDosResultados } from '../lib/resumoPeriodo'
import { maiuscula, plural } from '../lib/texto'
import { hojeDaLoja, mesDaLoja } from '../lib/turno'
import { useDados } from '../lib/useDados'
import { listarValesDoPeriodo } from '../lib/valeService'
import { dataValida, nomeMes, somarValores } from '../lib/vales'
import type { Fechamento, RelatorioDiario, StatusFechamento, Turno, Vale } from '../types/fechamento'

type Periodo = 'mes' | 'passado' | 'semana' | 'outro'

function periodosProntos(): Record<Exclude<Periodo, 'outro'>, [inicio: string, fim: string]> {
  const hoje = hojeDaLoja()
  const { inicio } = limitesDoMes(mesDaLoja())
  const fimPassado = diaAnterior(inicio)
  return {
    mes: [inicio, hoje],
    passado: [limitesDoMes(fimPassado.slice(0, 7)).inicio, fimPassado],
    semana: [somarDias(hoje, -6), hoje],
  }
}

interface Dados {
  fechamentos: Fechamento[]
  relatorios: RelatorioDiario[]
  fechados: DiaLojaFechada[]
}

/** Fechamentos e relatórios de cada noite, por período, com busca por palavra. */
export default function Historico() {
  const [params, setParams] = useSearchParams()
  const prontos = periodosProntos()
  const daUrl = (nome: string, padrao: string) => {
    const v = params.get(nome)
    return v && dataValida(v) ? v : padrao
  }
  // Nos primeiros dias do mês, "Este mês" viria quase vazio: começa pelos últimos 7 dias.
  const comeco = prontos.semana[0] < prontos.mes[0] ? prontos.semana : prontos.mes
  const de = daUrl('de', comeco[0])
  const ate = daUrl('ate', comeco[1])
  const invalido = de > ate
  // A busca fica no endereço, então volta junto ao navegar.
  const busca = params.get('busca') ?? ''
  const termo = busca.trim()
  const buscando = termo.length >= 2

  const [escolhendo, setEscolhendo] = useState(false)
  const pronto = (Object.keys(prontos) as (keyof typeof prontos)[]).find((p) => prontos[p][0] === de && prontos[p][1] === ate)
  const periodo: Periodo = escolhendo ? 'outro' : (pronto ?? 'outro')

  function mudar(novo: { de?: string; ate?: string; busca?: string }) {
    const p = { de, ate, busca, ...novo }
    setParams(p.busca ? p : { de: p.de, ate: p.ate }, { replace: true })
  }
  function escolherPeriodo(p: Periodo) {
    setEscolhendo(p === 'outro')
    if (p !== 'outro') mudar({ de: prontos[p][0], ate: prontos[p][1] })
  }

  const { dados, erro, carregando, recarregar } = useDados<Dados>(
    invalido ? null : `historico|${de}|${ate}`,
    async (automatica) => {
      const fechados = listarDiasLojaFechada(de, ate)
      const [fechamentos, relatorios, lojaFechada] = await Promise.all([
        listarFechamentos({ dataInicio: de, dataFim: ate }),
        listarRelatorios({ dataInicio: de, dataFim: ate }),
        // Dias de loja fechada são um extra: se falhar, a tela continua.
        automatica ? fechados : fechados.catch(() => [] as DiaLojaFechada[]),
      ])
      return { fechamentos, relatorios, fechados: lojaFechada }
    },
    { erro: 'Não consegui carregar o histórico.' },
  )

  return (
    <Pagina larga>
      <CabecalhoPagina titulo="Histórico" subtitulo="Toque numa noite para ver tudo dela." />
      <Abas soCelular rotulo="Noites ou relatórios" abas={ABAS_HISTORICO} atual="/historico" />

      <section aria-label="Período e busca" className="cartao space-y-3 p-3 lg:flex lg:flex-wrap lg:items-center lg:gap-3 lg:space-y-0">
        <Opcoes
          rotulo="Período"
          atual={periodo}
          onEscolher={escolherPeriodo}
          opcoes={[
            ['mes', 'Este mês'],
            ['passado', 'Mês passado'],
            ['semana', '7 dias'],
            ['outro', 'Datas'],
          ]}
        />
        <label className="flex items-center gap-2 rounded-xl border border-gray-300 px-3 transition-colors focus-within:border-marca-500 lg:min-w-64 lg:flex-1 dark:border-gray-600">
          <Search size={17} className="shrink-0 text-gray-500 dark:text-gray-400" aria-hidden />
          <input
            type="search"
            value={busca}
            onChange={(e) => mudar({ busca: e.target.value })}
            placeholder="Buscar: gás, vale Neto, troco..."
            aria-label="Buscar no período"
            className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
        {periodo === 'outro' && (
          <div className="grid grid-cols-2 gap-3 lg:w-full lg:max-w-md">
            <label className="space-y-1">
              <span className="block text-xs font-semibold text-gray-600 dark:text-gray-300">De</span>
              <input type="date" className="campo" value={de} onChange={(e) => e.target.value && mudar({ de: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-semibold text-gray-600 dark:text-gray-300">Até</span>
              <input type="date" className="campo" value={ate} onChange={(e) => e.target.value && mudar({ ate: e.target.value })} />
            </label>
          </div>
        )}
      </section>

      {invalido && <CaixaErro>A data "De" está depois da data "Até". Ajuste o período.</CaixaErro>}
      {erro && <CaixaErro onTentarDeNovo={recarregar}>{erro}</CaixaErro>}
      {carregando && <Carregando linhas={6} destaque />}
      {dados &&
        (buscando ? <Resultados dados={dados} de={de} ate={ate} termo={termo} /> : <DoPeriodo dados={dados} de={de} ate={ate} onMudou={recarregar} />)}
    </Pagina>
  )
}

interface Noite {
  data: string
  turno: Turno
  fechamento?: Fechamento
  relatorio?: RelatorioDiario
}

function DoPeriodo({ dados, de, ate, onMudou }: { dados: Dados; de: string; ate: string; onMudou: () => void }) {
  const { fechamentos, relatorios, fechados } = dados

  /** Da mais nova para a mais velha. Os dias antigos podem ter manhã e noite. */
  const noites = useMemo(() => {
    const lista = new Map<string, Noite>()
    const da = ({ data, turno }: { data: string; turno: Turno }) => {
      const chave = `${data}|${turno}`
      const noite = lista.get(chave) ?? { data, turno }
      lista.set(chave, noite)
      return noite
    }
    for (const f of fechamentos) da(f).fechamento = f
    for (const r of relatorios) da(r).relatorio = r
    return [...lista.values()].sort((a, b) => b.data.localeCompare(a.data) || b.turno.localeCompare(a.turno))
  }, [fechamentos, relatorios])

  const total = metricasDoMes(fechamentos)

  // Até ontem: a noite de hoje ainda pode ser feita.
  const ontem = diaAnterior(hojeDaLoja())
  const limite = ate < ontem ? ate : ontem
  const feitos = new Set(fechamentos.map((f) => f.data))
  const semFechamento = semDiasFechados(de <= limite ? datasEntre(de, limite).filter((d) => !feitos.has(d)) : [], fechados)

  const variosMeses = de.slice(0, 7) !== ate.slice(0, 7)
  return (
    <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-4 lg:space-y-0">
      <div className="space-y-3 lg:col-start-2 lg:space-y-4">
        {fechamentos.length > 0 && (
          <section aria-label="Resumo do período" className="cartao-destaque space-y-3 p-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-white/75">Total do caixa</p>
                <p className="text-lg font-bold tracking-tight">{formatarMoeda(total.vendas)}</p>
              </div>
              <div>
                <p className="text-xs text-white/75">Sobras e faltas somadas</p>
                <p className="text-lg font-bold tracking-tight">{formatarMoeda(total.diferenca)}</p>
              </div>
            </div>
            <p className="text-xs text-white/75">
              {fraseDosResultados({ fechou: total.dias - total.diasSobrou - total.diasFaltou, sobrou: total.diasSobrou, faltou: total.diasFaltou })}
            </p>
          </section>
        )}
        <DiasSemFechamento dias={semFechamento} contexto="no período" limite={31} onMudou={onMudou} />
        <Graficos fechamentos={fechamentos} de={de} ate={ate} />
      </div>

      {noites.length === 0 ? (
        <Vazio icone={History} titulo="Nada neste período">
          Escolha outro período para ver mais noites.
        </Vazio>
      ) : (
        <section aria-label="Noites do período" className="cartao overflow-hidden lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {noites.map((n, i) => (
              <Fragment key={`${n.data}|${n.turno}`}>
                {variosMeses && n.data.slice(0, 7) !== noites[i - 1]?.data.slice(0, 7) && (
                  <li className="titulo-bloco bg-gray-50 px-4 py-2 dark:bg-gray-800/50">{maiuscula(nomeMes(n.data.slice(0, 7)))}</li>
                )}
                <li>
                  <LinhaNoite {...n} comAtalhos />
                </li>
              </Fragment>
            ))}
          </ul>
        </section>
      )}
      <div className="lg:col-start-2">
        <DiasLojaFechada dias={fechados} onMudou={onMudou} />
      </div>
    </div>
  )
}

/** Total do caixa e sobras e faltas de cada dia (até dois meses, para caber na tela). */
function Graficos({ fechamentos, de, ate }: { fechamentos: Fechamento[]; de: string; ate: string }) {
  const dias = useMemo(() => {
    const datas = datasEntre(de, ate)
    if (datas.length > 62) return []
    const hoje = hojeDaLoja()
    return datas.map((data) => {
      const doDia = fechamentos.filter((f) => f.data === data)
      if (doDia.length === 0) return { data, vendas: data < hoje ? null : 0 }
      const diferenca = somarValores(doDia.map((f) => f.resultado.diferencaFinal))
      return { data, vendas: somarValores(doDia.map((f) => f.resultado.totalCaixa)), diferenca, status: statusPorDiferenca(diferenca) }
    })
  }, [fechamentos, de, ate])
  const comVenda = dias.filter((d) => (d.vendas ?? 0) > 0)
  if (comVenda.length < 2) return null
  const media = Math.round((somarValores(comVenda.map((d) => d.vendas ?? 0)) / comVenda.length) * 100) / 100
  const quantos = (s: StatusFechamento) => dias.filter((d) => d.status === s).length
  return (
    <Bloco titulo="Gráficos do período" icone={ChartColumn} recolhe>
      <h3 className="titulo-bloco">Total do caixa por dia</h3>
      <GraficoVendasDia dias={dias} mediaAtual={media} rotuloMedia="Média por dia" />
      <h3 className="titulo-bloco pt-2">Como o caixa fechou</h3>
      <BarraResultados fechou={quantos('fechou')} sobrou={quantos('sobrou')} faltou={quantos('faltou')} />
      <GraficoSobraFalta dias={dias.map((d) => ({ data: d.data, diferenca: d.diferenca ?? null }))} />
    </Bloco>
  )
}

/** Dias com algo que bate com o que foi digitado, mostrando onde achou. */
function Resultados({ dados, de, ate, termo }: { dados: Dados; de: string; ate: string; termo: string }) {
  // Os vales só são buscados quando há busca (para achar "vale do Neto", por exemplo).
  const vales = useDados<Vale[]>(`historico-vales|${de}|${ate}`, () => listarValesDoPeriodo(de, ate), { erro: 'sem vales' })
  const resultados = resultadosDaBusca({ fechamentos: dados.fechamentos, relatorios: dados.relatorios, vales: vales.dados ?? [] }, termo)
  const atalho = 'botao-secundario inline-flex min-h-9 items-center gap-1.5 px-3.5 text-[13px]'
  return (
    <section aria-label="Resultado da busca" className="space-y-3">
      {resultados.length > 0 && (
        <p className="px-1 text-sm text-gray-700 dark:text-gray-200">
          {plural(resultados.length, 'dia')} com “{termo}” no período
        </p>
      )}
      {vales.carregando && <p className="px-1 text-sm text-gray-600 dark:text-gray-300">Procurando também nos vales...</p>}
      {vales.erro && <Aviso tom="atencao">Não consegui procurar nos vales agora. O resto foi procurado.</Aviso>}
      {resultados.length === 0 && !vales.carregando && (
        <Vazio icone={SearchX} titulo={`Nada com “${termo}” neste período`}>
          Procure com menos letras ou escolha um período maior.
        </Vazio>
      )}
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        {resultados.map((r) => (
          <article key={`${r.data}|${r.turno}`} className="cartao space-y-3 p-4">
            <div className="flex items-center gap-3">
              <Folhinha data={r.data} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{r.fechamento?.responsavel || maiuscula(nomeMes(r.data.slice(0, 7)))}</p>
                {r.turno === 'manha' && <SeloManha />}
              </div>
              {r.fechamento && <SeloResultado status={r.fechamento.resultado.status} diferenca={r.fechamento.resultado.diferencaFinal} />}
            </div>
            <ul className="space-y-2 border-t border-gray-100 pt-3 dark:border-gray-800">
              {r.achados.map((a, i) => (
                <li key={i} className="flex justify-between gap-3 text-sm">
                  <span className="min-w-0 text-gray-900 dark:text-gray-100">
                    <span className="block text-xs text-gray-500 dark:text-gray-400">{a.rotulo}</span>
                    {a.texto}
                  </span>
                  {a.valor !== undefined && <span className="shrink-0 self-end font-semibold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(a.valor)}</span>}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              {r.fechamento && (
                <Link to={`/fechamento/${r.fechamento.id}`} className={atalho}>
                  <History size={15} aria-hidden /> Abrir fechamento
                </Link>
              )}
              {r.relatorio && (
                <Link to={`/relatorios/${r.relatorio.id}`} className={atalho}>
                  <FileText size={15} aria-hidden /> Abrir relatório
                </Link>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
