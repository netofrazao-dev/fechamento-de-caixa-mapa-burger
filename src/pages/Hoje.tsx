import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, DatabaseBackup, Smartphone, Wallet } from 'lucide-react'
import { CaixaErro } from '../components/Avisos'
import CartaoNoite from '../components/CartaoNoite'
import GraficoVendasDia from '../components/graficos/GraficoVendasDia'
import { BotaoPendencia, Pendencias, Saudacao, TituloComAtalho, UltimasNoites, type Pendencia } from '../components/Inicio'
import { Carregando, IconeBloco, Numero, Pagina } from '../components/ui'
import { buscarAcerto } from '../lib/acertoService'
import { comMarmitasDoRelatorio, formatarMoeda } from '../lib/calculations'
import { compararMeses, variacao, type Comparacao } from '../lib/comparacao'
import { copiaAtrasada as calcularCopiaAtrasada, ultimaCopiaBaixada } from '../lib/copiaService'
import { datasEntre, diaAnterior, limitesDoMes } from '../lib/datas'
import { mensagemErro } from '../lib/erros'
import { listarFechamentos } from '../lib/fechamentoService'
import { useInstalarApp } from '../lib/instalar'
import { listarDiasLojaFechada, marcarLojaFechada, semDiasFechados, type DiaLojaFechada } from '../lib/lojaFechadaService'
import { noitesPorTerminar } from '../lib/noite'
import { COR_DIFERENCA, statusPorDiferenca } from '../lib/relatorioResumo'
import { listarRelatorios } from '../lib/relatorioService'
import { ultimoDiaPronto } from '../lib/resumoPeriodo'
import { inicioDaSemana } from '../lib/semana'
import { maiuscula, plural } from '../lib/texto'
import { hojeDaLoja } from '../lib/turno'
import { useDados } from '../lib/useDados'
import { useRascunhosAbertos } from '../lib/useRascunhosAbertos'
import { listarValesDoMes } from '../lib/valeService'
import { nomeMes, somarMeses, somarValores } from '../lib/vales'
import type { AcertoFechado, Fechamento, RelatorioDiario, Vale } from '../types/fechamento'

interface Dados {
  fechamentos: Fechamento[]
  fechamentosAnterior: Fechamento[]
  relatorios: RelatorioDiario[]
  vales: Vale[] | null
  valesAnterior: Vale[] | null
  acertoAnterior: AcertoFechado | null | 'indisponivel'
  fechados: DiaLojaFechada[]
}

/** Só o nome do mês: "novembro". */
const soMes = (mes: string) => nomeMes(mes).split(' de ')[0]

/** Início do dono: a noite de hoje, o que precisa de atenção e como vai o mês. */
export default function Hoje() {
  // Depois da meia-noite, a noite em andamento ainda é a do dia anterior.
  const hoje = hojeDaLoja()
  const ontem = diaAnterior(hoje)
  const mes = hoje.slice(0, 7)
  const mesAnterior = somarMeses(mes, -1)
  const { rascunhos } = useRascunhosAbertos()

  const { dados, erro, recarregar } = useDados<Dados>(
    `inicio|${mes}`,
    async (automatica) => {
      const atual = limitesDoMes(mes)
      const antes = limitesDoMes(mesAnterior)
      // Sem os extras (vales, acerto, dias fechados) a tela ainda abre; sem os fechamentos e relatórios, não.
      const [[fechamentos, fechamentosAnterior, relatorios], extras] = await Promise.all([
        Promise.all([
          listarFechamentos({ dataInicio: atual.inicio, dataFim: atual.fim }),
          listarFechamentos({ dataInicio: antes.inicio, dataFim: antes.fim }),
          listarRelatorios({ dataInicio: antes.inicio, dataFim: atual.fim }),
        ]),
        Promise.allSettled([listarValesDoMes(mes), listarValesDoMes(mesAnterior), buscarAcerto(mesAnterior), listarDiasLojaFechada(antes.inicio, atual.fim)]),
      ])
      // Atualização automática que falhou (internet instável): a tela fica como estava.
      const falhou = extras.find((x) => x.status === 'rejected')
      if (automatica && falhou) throw falhou.reason
      const [vales, valesAnterior, acerto, fechados] = extras
      return {
        // Marmitas contam pelo relatório do dia (dias antigos: pelo fechamento).
        fechamentos: comMarmitasDoRelatorio(fechamentos, relatorios),
        fechamentosAnterior: comMarmitasDoRelatorio(fechamentosAnterior, relatorios),
        relatorios,
        vales: vales.status === 'fulfilled' ? vales.value : null,
        valesAnterior: valesAnterior.status === 'fulfilled' ? valesAnterior.value : null,
        acertoAnterior: acerto.status === 'fulfilled' ? acerto.value : 'indisponivel',
        fechados: fechados.status === 'fulfilled' ? fechados.value : [],
      }
    },
    { erro: 'Não consegui carregar os dados agora.', intervaloMs: 120_000 },
  )

  const todos = useMemo(() => (dados ? [...dados.fechamentos, ...dados.fechamentosAnterior].sort((a, b) => b.data.localeCompare(a.data)) : []), [dados])
  const daNoite = (data: string) => (x: { data: string; turno: string }) => x.data === data && x.turno === 'noite'
  const comparacao = useMemo(
    () => (dados ? compararMeses({ mes, ...dados, hoje: ultimoDiaPronto(dados.fechamentos, hoje) }) : null),
    [dados, mes, hoje],
  )

  return (
    <Pagina larga>
      <Saudacao />
      {erro && <CaixaErro onTentarDeNovo={recarregar}>{erro} Os botões abaixo continuam funcionando.</CaixaErro>}
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start lg:gap-4">
        <div className="space-y-3 lg:space-y-4">
          <CartaoNoite
            dia={hoje}
            fechamento={todos.find(daNoite(hoje))}
            relatorio={dados?.relatorios.find(daNoite(hoje))}
            rascunhos={rascunhos}
            carregando={!dados && !erro}
            falhou={Boolean(erro)}
            dono
          />
          {dados && <OQueFalta dados={dados} todos={todos} rascunhos={rascunhos} ontem={ontem} mes={mes} onMudou={recarregar} />}
          {dados && <UltimasNoites fechamentos={todos.filter((f) => f.data < hoje && f.turno === 'noite').slice(0, 5)} relatorios={dados.relatorios} />}
        </div>
        <div className="space-y-3 lg:space-y-4">
          {!dados && !erro && <Carregando linhas={3} />}
          {comparacao && <MesAteAgora mes={mes} comparacao={comparacao} />}
          {dados && <UltimosDias todos={todos} hoje={hoje} />}
          {dados?.vales && <ValesDoMes mes={mes} vales={dados.vales} />}
          <Lembretes />
        </div>
      </div>
    </Pagina>
  )
}

interface PropsFalta {
  dados: Dados
  todos: Fechamento[]
  rascunhos: Parameters<typeof noitesPorTerminar>[0]['rascunhos']
  ontem: string
  mes: string
  onMudou: () => void
}

/** Noites por terminar, dias sem fechamento e o acerto do mês passado. */
function OQueFalta({ dados, todos, rascunhos, ontem, mes, onMudou }: PropsFalta) {
  const [marcando, setMarcando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  /** "Ontem ficou sem fechamento" → a loja não abriu (folga, feriado). */
  async function lojaFechada() {
    if (marcando) return
    setMarcando(true)
    setErro(null)
    try {
      await marcarLojaFechada(ontem)
      onMudou()
    } catch (e) {
      setErro(mensagemErro(e, 'Não consegui marcar a loja fechada.'))
    } finally {
      setMarcando(false)
    }
  }

  const itens: Pendencia[] = []
  const ontemFechada = dados.fechados.some((f) => f.data === ontem)
  for (const n of noitesPorTerminar({ ontem, fechamentos: todos, relatorios: dados.relatorios, rascunhos })) {
    if (!n.semNada) itens.push(n)
    else if (!ontemFechada) {
      itens.push({
        ...n,
        outra: (
          <BotaoPendencia disabled={marcando} onClick={() => void lojaFechada()}>
            Loja fechada
          </BotaoPendencia>
        ),
      })
    }
  }

  // Até ontem (o de hoje ainda pode ser feito); dias de loja fechada não contam.
  const { inicio } = limitesDoMes(mes)
  const feitos = new Set(dados.fechamentos.map((f) => f.data))
  const semFechamento =
    inicio <= ontem && ontem.slice(0, 7) === mes ? semDiasFechados(datasEntre(inicio, ontem).filter((d) => !feitos.has(d)), dados.fechados) : []
  if (semFechamento.length > 1) {
    itens.push({ texto: `${semFechamento.length} dias de ${soMes(mes)} estão sem fechamento.`, link: `/mensal?mes=${mes}`, acao: 'Ver os dias' })
  }

  const mesAnterior = somarMeses(mes, -1)
  if (dados.acertoAnterior === null && (dados.valesAnterior ?? []).some((v) => !v.excluidoEm)) {
    itens.push({
      texto: `O acerto de ${soMes(mesAnterior)} (vales + consumo) ainda está aberto. Feche depois de descontar na folha.`,
      link: `/acerto?mes=${mesAnterior}`,
      acao: 'Abrir o acerto',
    })
  }
  return <Pendencias itens={itens} erro={erro} />
}

function MesAteAgora({ mes, comparacao: { atual, anterior } }: { mes: string; comparacao: Comparacao }) {
  const antes = somarMeses(mes, -1)
  const titulo = `${maiuscula(soMes(mes))} até agora`
  // Dia 1º antes de fechar: nada para somar nem comparar (daria "-100%"). O que interessa é como o outro mês terminou.
  if (atual.dias === 0) {
    return (
      <section aria-label="Resumo do mês" className="cartao space-y-3 p-4">
        <TituloComAtalho titulo={titulo} atalho={`Ver ${soMes(antes)}`} para={`/mensal?mes=${antes}`} />
        <p className="text-sm text-gray-600 dark:text-gray-300">Os números de {soMes(mes)} aparecem aqui depois do primeiro fechamento.</p>
      </section>
    )
  }
  const v = variacao(atual.vendas, anterior.vendas)
  return (
    <section aria-label="Resumo do mês" className="cartao space-y-4 p-4">
      <TituloComAtalho titulo={titulo} atalho="Ver o mês" para={`/mensal?mes=${mes}`} />
      <div>
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Total do caixa</p>
        <p className="text-[28px] leading-tight font-extrabold tracking-tight text-gray-900 dark:text-gray-50">{formatarMoeda(atual.vendas)}</p>
        {v.sentido !== 'sem-base' && (
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
            <span className={`font-bold ${v.sentido === 'subiu' ? 'text-green-700 dark:text-green-400' : v.sentido === 'caiu' ? 'text-red-700 dark:text-red-400' : ''}`}>
              {v.sentido === 'subiu' ? '▲' : v.sentido === 'caiu' ? '▼' : '='} {v.texto}
            </span>{' '}
            comparado aos mesmos dias de {soMes(antes)}
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 border-t border-gray-100 pt-3 dark:border-gray-800">
        <Numero rotulo="Média por dia" valor={formatarMoeda(atual.mediaDia)} />
        <Numero rotulo="Sobras e faltas somadas" valor={formatarMoeda(atual.diferenca)} cor={COR_DIFERENCA[statusPorDiferenca(atual.diferenca)]} />
      </div>
    </section>
  )
}

function UltimosDias({ todos, hoje }: { todos: Fechamento[]; hoje: string }) {
  const dias = useMemo(() => {
    const lista = [hoje]
    while (lista.length < 7) lista.unshift(diaAnterior(lista[0]))
    return lista.map((data) => {
      const doDia = todos.filter((f) => f.data === data)
      if (doDia.length === 0) return { data, vendas: data === hoje ? 0 : null }
      const diferenca = somarValores(doDia.map((f) => f.resultado.diferencaFinal))
      return { data, vendas: somarValores(doDia.map((f) => f.resultado.totalCaixa)), diferenca, status: statusPorDiferenca(diferenca) }
    })
  }, [todos, hoje])
  const comVenda = dias.filter((d) => (d.vendas ?? 0) > 0)
  if (comVenda.length === 0) return null
  const media = Math.round((somarValores(comVenda.map((d) => d.vendas ?? 0)) / comVenda.length) * 100) / 100
  return (
    <section aria-label="Últimos 7 dias" className="cartao space-y-3 p-4">
      {/* A semana da última noite fechada: na segunda, a semana nova ainda está vazia. */}
      <TituloComAtalho titulo="Últimos 7 dias" atalho="Ver a semana" para={`/semanal?inicio=${inicioDaSemana(comVenda[comVenda.length - 1].data)}`} />
      <GraficoVendasDia dias={dias} mediaAtual={media} rotuloMedia="Média dos 7 dias" />
    </section>
  )
}

function ValesDoMes({ mes, vales }: { mes: string; vales: Vale[] }) {
  const ativos = vales.filter((v) => !v.excluidoEm)
  return (
    <Link to={`/vales?mes=${mes}`} className="cartao linha-toque flex items-center gap-3 p-4">
      <IconeBloco icone={Wallet} tom="neutro" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-gray-900 dark:text-gray-100">Vales de {soMes(mes)}</span>
        <span className="block text-xs text-gray-600 dark:text-gray-300">{ativos.length > 0 ? plural(ativos.length, 'vale') : 'Nenhum vale ainda'}</span>
      </span>
      <span className="font-bold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(somarValores(ativos.map((v) => v.valor)))}</span>
      <ChevronRight size={18} className="-ml-1 shrink-0 text-gray-400" aria-hidden />
    </Link>
  )
}

/** Cópia de segurança atrasada e instalar o app no celular. */
function Lembretes() {
  const instalar = useInstalarApp()
  const ultimaCopia = ultimaCopiaBaixada()
  return (
    <>
      {calcularCopiaAtrasada() && (
        <Link to="/cadastros#copia" className="cartao linha-toque flex items-center gap-3 p-4">
          <IconeBloco icone={DatabaseBackup} tom="neutro" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-gray-900 dark:text-gray-100">Baixar cópia de segurança</span>
            <span className="block text-xs text-gray-600 dark:text-gray-300">
              {ultimaCopia ? 'Faz mais de 30 dias desde a última cópia baixada neste aparelho.' : 'Nenhuma cópia baixada neste aparelho ainda.'} Leva 10 segundos.
            </span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-gray-400" aria-hidden />
        </Link>
      )}
      {(instalar.podeInstalar || instalar.instrucaoIPhone) && (
        <section className="cartao flex items-start gap-3 p-4">
          <IconeBloco icone={Smartphone} tom="neutro" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold text-gray-900 dark:text-gray-100">Instale o app neste aparelho</p>
            {instalar.podeInstalar ? (
              <>
                <p className="text-xs text-gray-600 dark:text-gray-300">Fica com ícone na tela inicial e abre em tela cheia.</p>
                <button type="button" onClick={() => void instalar.instalar()} className="botao-secundario mt-2.5 px-4 py-2.5 text-sm">
                  Instalar agora
                </button>
              </>
            ) : (
              <p className="text-xs text-gray-600 dark:text-gray-300">
                No iPhone: toque em <strong>Compartilhar</strong> (quadrado com seta) e depois em <strong>Adicionar à Tela de Início</strong>.
              </p>
            )}
          </div>
        </section>
      )}
    </>
  )
}
