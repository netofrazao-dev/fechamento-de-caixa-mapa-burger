import { useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileText,
  History,
  Image as ImageIcon,
  Pencil,
  PieChart,
  Scale,
  Smartphone,
  Store,
  TrendingUp,
  UtensilsCrossed,
} from 'lucide-react'
import { BotaoExcluir, CaixaErro } from '../components/Avisos'
import BarrasHorizontais from '../components/graficos/BarrasHorizontais'
import MiniaturasPrints from '../components/MiniaturasPrints'
import { Aviso, Bloco, CabecalhoPagina, Carregando, Pagina } from '../components/ui'
import { mudancasFechamento, ROTULO_OPERACAO_AUDITORIA } from '../lib/auditoria'
import { listarAuditoria } from '../lib/auditoriaService'
import { useAuth } from '../lib/auth'
import { formatarMoeda, STATUS_COLOR, STATUS_LABEL, totalMarmitas, totalVendasDoDia, vendasDoBrendi } from '../lib/calculations'
import { diaDaSemana, formatarDataBr, formatarDataHora, formatarDiaMes, somarDias } from '../lib/datas'
import { mensagemErro } from '../lib/erros'
import { buscarFechamentoPorId, excluirFechamento, listarFechamentos } from '../lib/fechamentoService'
import { carregarPdf, DICA_PAPEL_80MM } from '../lib/pdfSobDemanda'
import { listaDePrints } from '../lib/prints'
import { formasDePagamento, notaDinheiroGaveta, situacaoDoCaixa } from '../lib/relatorioResumo'
import { buscarRelatorioDoDia } from '../lib/relatorioService'
import { resumoSangrias } from '../lib/sangrias'
import { maiuscula } from '../lib/texto'
import { DO_TURNO, parametroTurno } from '../lib/turno'
import { useEsquecerAvisoDaNavegacao } from '../lib/useAtualizarAoVoltar'
import { useDados } from '../lib/useDados'
import { usePrintsDoFechamento } from '../lib/usePrintsDoFechamento'
import { listarValesDoDia } from '../lib/valeService'
import { somarValores } from '../lib/vales'
import type { Fechamento, RelatorioDiario, Vale } from '../types/fechamento'

const AO_HISTORICO = { para: '/historico', texto: 'Voltar ao histórico' }

/** Um fechamento salvo, com tudo o que foi lançado naquela noite. */
export default function FechamentoDetalhe() {
  const { id } = useParams<{ id: string }>()
  const { dados: f, erro, carregando, recarregar } = useDados(id ? `fechamento|${id}` : null, () => buscarFechamentoPorId(id!), {
    erro: 'Não consegui abrir o fechamento.',
  })
  if (f) return <Detalhe key={f.id} f={f} />
  return (
    <Pagina larga>
      <CabecalhoPagina titulo="Fechamento" voltar={AO_HISTORICO} />
      {erro && <CaixaErro onTentarDeNovo={recarregar}>{erro}</CaixaErro>}
      {carregando && <Carregando destaque linhas={5} />}
    </Pagina>
  )
}

function Detalhe({ f }: { f: Fechamento }) {
  const { papel } = useAuth()
  const navigate = useNavigate()
  const estado = useLocation().state as { salvo?: string; pdfBaixado?: boolean } | null
  // "Fechamento salvo." vindo da navegação não volta ao recarregar a página.
  useEsquecerAvisoDaNavegacao(Boolean(estado?.salvo))
  const prints = listaDePrints(usePrintsDoFechamento(f).prints)

  const [erroPdf, setErroPdf] = useState<string | null>(null)
  // Fechamento novo já baixa o recibo ao salvar: mostra a dica do papel junto.
  const [dica, setDica] = useState<string | null>(() => (estado?.pdfBaixado ? DICA_PAPEL_80MM : null))

  // O resto da mesma noite: o relatório e os vales. Se falhar, o fechamento continua na tela.
  const { dados: noite } = useDados(
    `noite|${f.data}|${f.turno}`,
    async (automatica) => {
      const relatorio = buscarRelatorioDoDia(f.data, f.turno)
      const vales = listarValesDoDia(f.data, f.turno)
      const [r, v] = await Promise.all(automatica ? [relatorio, vales] : [relatorio.catch(() => null), vales.catch(() => [] as Vale[])])
      return { relatorio: r, vales: v }
    },
    { erro: 'sem relatório' },
  )
  const relatorio = noite?.relatorio

  async function baixarPdf() {
    setErroPdf(null)
    try {
      const pdf = await carregarPdf()
      // Recibo com as marmitas contadas no relatório do dia (fechamentos antigos: as daqui).
      pdf.gerarPdfFechamento(relatorio?.marmitas?.length ? { ...f, marmitas: relatorio.marmitas } : f)
      setDica(DICA_PAPEL_80MM)
    } catch (e) {
      setErroPdf(mensagemErro(e, 'Não consegui gerar o PDF.'))
    }
  }

  const { resultado: r } = f
  const vendas = totalVendasDoDia(f)
  const nota = notaDinheiroGaveta([f])
  // Marmitas: contadas no relatório do dia (fechamentos antigos: contadas aqui).
  const marmitas = relatorio?.marmitas?.length ? relatorio.marmitas : f.marmitas
  const acao = 'flex flex-col items-center justify-center gap-1 rounded-xl px-3 py-2.5 text-center text-xs lg:flex-row lg:gap-2 lg:px-4 lg:text-sm'
  return (
    <Pagina larga>
      <CabecalhoPagina
        titulo={`${f.turno === 'noite' ? 'Noite' : 'Manhã'} de ${formatarDataBr(f.data)}`}
        subtitulo={
          <>
            {maiuscula(diaDaSemana(f.data))}
            {f.responsavel && (
              <>
                {' · Quem fechou: '}
                <strong className="text-gray-900 dark:text-gray-50">{f.responsavel}</strong>
              </>
            )}
          </>
        }
        voltar={AO_HISTORICO}
        acao={<Vizinhas f={f} />}
      />

      {estado?.salvo && <Aviso tom="sucesso">{estado.salvo}</Aviso>}
      {dica && <Aviso tom="info">{dica}</Aviso>}
      {erroPdf && <CaixaErro>{erroPdf}</CaixaErro>}

      <section aria-label="Resultado" className={`rounded-2xl border-2 p-4 lg:flex lg:items-center lg:justify-between lg:gap-8 lg:p-5 ${STATUS_COLOR[r.status]}`}>
        <div>
          <p className="flex flex-wrap items-baseline gap-x-3 text-lg font-extrabold tracking-wide">
            {STATUS_LABEL[r.status]}
            {r.status !== 'fechou' && <span className="text-2xl tracking-tight">{formatarMoeda(Math.abs(r.diferencaFinal))}</span>}
          </p>
          <p className="mt-0.5 text-sm">{situacaoDoCaixa(r.diferencaFinal, r.ajusteAplicado).frase}</p>
        </div>
        <div className="mt-3 grid shrink-0 grid-cols-2 gap-2 lg:mt-0">
          {[
            ['Caixa', r.totalCaixa],
            ['Sistema', r.totalSistema],
          ].map(([nome, valor]) => (
            <div key={nome} className="rounded-xl bg-white/75 px-3.5 py-2 lg:min-w-40 dark:bg-gray-900/60">
              <p className="text-xs font-medium text-gray-600 dark:text-gray-300">{nome}</p>
              <p className="text-lg font-bold tracking-tight text-gray-900 dark:text-gray-50">{formatarMoeda(Number(valor))}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2 lg:flex">
        <Link to={relatorio ? `/relatorios/${relatorio.id}` : `/relatorios/novo?data=${f.data}${parametroTurno(f.turno)}`} className={`botao-primario ${acao}`}>
          <FileText size={18} aria-hidden /> {noite && !relatorio ? 'Fazer relatório' : `Relatório ${DO_TURNO[f.turno]}`}
        </Link>
        <button type="button" onClick={baixarPdf} className={`cartao linha-toque font-semibold text-gray-800 dark:text-gray-100 ${acao}`}>
          <FileDown size={18} aria-hidden /> PDF (impressão)
        </button>
        <Link to={`/fechamento/${f.id}/editar`} className={`cartao linha-toque font-semibold text-gray-800 dark:text-gray-100 ${acao}`}>
          <Pencil size={18} aria-hidden /> Editar
        </Link>
      </div>

      <div className="space-y-3 lg:columns-2 lg:gap-4 lg:space-y-0 lg:[&>*]:mb-4 lg:[&>*]:break-inside-avoid">
        {vendas !== null && (
          <Bloco icone={TrendingUp} titulo="Total de vendas do dia">
            <dl>
              <Linha nome="Total de vendas (LC)" valor={f.totalVendasLC} />
              <Linha nome="+ Brendi (com o dinheiro)" valor={vendasDoBrendi(f.brendi)} />
              <Linha nome="= Total de vendas do dia" valor={vendas} total />
            </dl>
          </Bloco>
        )}

        <Bloco icone={PieChart} titulo="Formas de pagamento">
          <BarrasHorizontais itens={formasDePagamento([f])} porcentagem total rotuloTotal="Total do caixa" descricao="Total do caixa por forma de pagamento" />
          {nota && <p className="text-xs text-gray-600 dark:text-gray-300">{nota}</p>}
        </Bloco>

        <Bloco icone={Scale} titulo="Conferência com o sistema">
          <dl>
            <Linha nome="Total Caixa (LC + Brendi)" valor={r.totalCaixa} />
            <Linha nome="Total LC Sistema" valor={f.totalLCSistema} />
            <Linha nome="Total Sistema" valor={r.totalSistema} />
            {f.ajuste.tipo && <Linha nome="Diferença antes do ajuste" valor={r.diferencaOriginal} />}
            {f.ajuste.tipo && <Linha nome={`Ajuste (${f.ajuste.tipo === 'adicionar' ? 'adicionado' : 'removido'})`} valor={r.ajusteAplicado} />}
            <Linha nome="Diferença final" valor={r.diferencaFinal} total />
          </dl>
          {f.observacoes && <Observacao titulo="Observações">{f.observacoes}</Observacao>}
        </Bloco>

        <Bloco icone={Store} titulo="Caixa LC">
          <dl>
            <Linha nome="Dinheiro abertura" valor={f.lc.dinheiroAbertura} nota="não entra no total" />
            {f.suprimento > 0 && <Linha nome="Suprimento" valor={f.suprimento} nota={f.suprimentoObs || 'não entra no total'} />}
            <Linha nome="Dinheiro fechamento" valor={f.lc.dinheiroFechamento} />
            <Linha nome="PIX" valor={f.lc.pix} />
            <Linha nome="Débito" valor={f.lc.debito} />
            <Linha nome="Crédito" valor={f.lc.credito} />
            <Linha nome="Consumo loja" valor={f.lc.consumoLoja} />
            <Linha nome="A prazo" valor={f.lc.aPrazo} />
            <Linha nome="Ticket" valor={f.lc.ticket} />
            <Linha nome="Total LC" valor={r.totalLC} total />
          </dl>
        </Bloco>

        <Bloco icone={Smartphone} titulo="Brendi">
          <dl>
            <Linha nome="PIX" valor={f.brendi.pix} />
            <Linha nome="Débito" valor={f.brendi.debito} />
            <Linha nome="Crédito" valor={f.brendi.credito} />
            <Linha nome="Crédito Online" valor={f.brendi.creditoOnline} />
            <Linha nome="Dinheiro" valor={f.brendi.dinheiro} nota="fora do Total Brendi" />
            <Linha nome="Total Brendi" valor={r.totalBrendi} total />
          </dl>
          {f.brendiObs && <Observacao titulo="Observação do Brendi">{f.brendiObs}</Observacao>}
        </Bloco>

        {noite && ((relatorio?.sangrias.length ?? 0) > 0 || noite.vales.length > 0) && <SangriasDoDia relatorio={relatorio ?? null} vales={noite.vales} />}

        {f.sangrias.length > 0 && (
          <Bloco icone={Banknote} titulo="Sangrias lançadas no fechamento (antigas)">
            <dl>
              {f.sangrias.map((s, i) => (
                <Linha key={s.id ?? i} nome={s.motivo || '—'} valor={s.valor} />
              ))}
              <Linha nome="Total" valor={somarValores(f.sangrias.map((s) => s.valor))} total />
            </dl>
          </Bloco>
        )}

        {prints.length > 0 && (
          <Bloco icone={ImageIcon} titulo="Prints">
            <MiniaturasPrints prints={prints} />
          </Bloco>
        )}

        {/* Marmitas: só nos dias antigos da manhã. */}
        {marmitas.length > 0 && (
          <Bloco icone={UtensilsCrossed} titulo={`Marmitas vendidas · ${totalMarmitas(marmitas)}`}>
            <dl>
              {[...marmitas]
                .sort((a, b) => b.quantidade - a.quantidade)
                .map((m) => (
                  <Linha key={m.prato} nome={m.prato} valor={m.quantidade} mostrar={String} />
                ))}
            </dl>
          </Bloco>
        )}
      </div>

      {/* Alterações e excluir são só do dono (o banco também não deixa o login da noite). */}
      {papel !== 'noite' && (
        <>
          <Alteracoes f={f} />
          <BotaoExcluir
            rotulo="Excluir fechamento"
            descricao={`Excluir o fechamento de ${formatarDataBr(f.data)}? Ele some do histórico e dos relatórios, e os prints são apagados (fica só uma cópia dos valores na auditoria).`}
            onExcluir={async () => {
              try {
                await excluirFechamento(f.id)
              } catch (e) {
                throw new Error(mensagemErro(e, 'Não consegui excluir.'))
              }
              navigate('/historico', { replace: true })
            }}
          />
        </>
      )}
    </Pagina>
  )
}

/** Setas para a noite anterior e a próxima, sem voltar para a lista. */
function Vizinhas({ f }: { f: Fechamento }) {
  const { dados: perto } = useDados(`perto|${f.data}`, () => listarFechamentos({ dataInicio: somarDias(f.data, -15), dataFim: somarDias(f.data, 15) }), {
    erro: 'sem vizinhas',
  })
  const [anterior, proxima] = useMemo(() => {
    const ordem = [...(perto ?? [])].sort((a, b) => a.data.localeCompare(b.data) || a.turno.localeCompare(b.turno))
    const aqui = ordem.findIndex((x) => x.id === f.id)
    return aqui < 0 ? [] : [ordem[aqui - 1], ordem[aqui + 1]]
  }, [perto, f.id])
  const botao = 'flex h-10 w-10 items-center justify-center rounded-xl'
  const seta = (para: Fechamento | undefined, nome: string, icone: ReactNode) =>
    para ? (
      // Troca a tela no lugar: "Voltar ao histórico" continua voltando para a lista.
      <Link to={`/fechamento/${para.id}`} replace aria-label={`${nome} (${formatarDiaMes(para.data)})`} title={`${nome} (${formatarDiaMes(para.data)})`} className={`cartao linha-toque ${botao}`}>
        {icone}
      </Link>
    ) : (
      <span aria-hidden className={`${botao} text-gray-300 dark:text-gray-700`}>
        {icone}
      </span>
    )
  return (
    <div className="flex gap-1.5">
      {seta(anterior, 'Fechamento anterior', <ChevronLeft size={20} />)}
      {seta(proxima, 'Próximo fechamento', <ChevronRight size={20} />)}
    </div>
  )
}

/** Quem mudou o quê neste fechamento (buscado só quando a pessoa abre). */
function Alteracoes({ f }: { f: Fechamento }) {
  const [aberto, setAberto] = useState(false)
  const { dados: registros, erro } = useDados(aberto ? `alteracoes|${f.id}|${f.updatedAt ?? ''}` : null, () => listarAuditoria('fechamentos', f.id), {
    erro: 'Não consegui carregar as alterações.',
  })
  return (
    <Bloco recolhe="sempre" onAbrir={() => setAberto(true)} icone={History} titulo="Histórico de alterações">
      <div className="space-y-2.5 text-sm">
        <p className="text-gray-600 dark:text-gray-300">Salvo pela primeira vez em {formatarDataHora(f.createdAt)}.</p>
        {erro && <p className="text-red-800 dark:text-red-300">{erro}</p>}
        {!registros && !erro && <p className="text-gray-600 dark:text-gray-300">Carregando...</p>}
        {registros?.length === 0 && <p className="text-gray-600 dark:text-gray-300">Nenhuma alteração registrada.</p>}
        {registros?.map((r) => (
          <div key={r.id}>
            <p className="text-gray-900 dark:text-gray-100">
              <strong>{ROTULO_OPERACAO_AUDITORIA[r.operacao]}</strong>
              <span className="text-gray-600 dark:text-gray-300">
                {' '}
                · {formatarDataHora(r.registradoEm)}
                {r.usuario && ` · ${r.usuario}`}
              </span>
            </p>
            {mudancasFechamento(r).map((m) => (
              <p key={m} className="pl-3 text-gray-600 dark:text-gray-300">
                {m}
              </p>
            ))}
          </div>
        ))}
      </div>
    </Bloco>
  )
}

/** Sangrias do relatório do dia por tipo, vales do dia e o PIX do patrão à parte. */
function SangriasDoDia({ relatorio, vales }: { relatorio: RelatorioDiario | null; vales: Vale[] }) {
  const r = resumoSangrias(relatorio?.sangrias ?? [], vales)
  const motivos = (lista: typeof r.compras) => lista.map((s) => ({ nome: s.motivo || '—', valor: s.valor }))
  const grupos = [
    { titulo: 'Compras ($)', itens: motivos(r.compras) },
    { titulo: 'Pagamentos', itens: motivos(r.pagamentos) },
    { titulo: 'Vales', itens: vales.map((v) => ({ nome: v.funcionario + (v.observacao ? ` (${v.observacao})` : ''), valor: v.valor })) },
  ].filter((g) => g.itens.length > 0)
  return (
    <Bloco icone={Banknote} titulo="Sangrias e vales do dia">
      {grupos.map((g) => (
        <div key={g.titulo}>
          <h3 className="titulo-bloco">{g.titulo}</h3>
          <dl>
            {g.itens.map((i, n) => (
              <Linha key={n} {...i} />
            ))}
          </dl>
        </div>
      ))}
      {grupos.length > 0 && (
        <dl>
          <Linha nome="Total retirado do caixa" valor={r.totalSangrias} total />
        </dl>
      )}
      {r.pix.length > 0 && (
        <Aviso tom="info">
          <p className="font-semibold">Compras no PIX do patrão (fora do total)</p>
          {r.pix.map((s, n) => (
            <p key={n} className="flex justify-between gap-3">
              <span>{s.motivo || '—'}</span>
              <span className="tabular-nums">{formatarMoeda(s.valor)}</span>
            </p>
          ))}
        </Aviso>
      )}
    </Bloco>
  )
}

function Observacao({ titulo, children }: { titulo: string; children: string }) {
  return (
    <div className="rounded-xl bg-gray-50 p-3 text-sm dark:bg-gray-800/50">
      <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">{titulo}</p>
      <p className="mt-0.5 whitespace-pre-wrap text-gray-900 dark:text-gray-100">{children}</p>
    </div>
  )
}

/** Nome e valor. O zerado fica mais apagado, para os valores de verdade se destacarem. */
function Linha({ nome, valor, total, nota, mostrar = formatarMoeda }: { nome: string; valor: number; total?: boolean; nota?: string; mostrar?: (v: number) => string }) {
  const cor = valor === 0 && !total ? 'text-gray-500 dark:text-gray-400' : 'text-gray-900 dark:text-gray-50'
  return (
    <div className={`flex justify-between gap-3 py-1 text-sm ${total ? 'mt-1.5 border-t border-gray-200 pt-2.5 font-bold dark:border-gray-800' : ''}`}>
      <dt className={total ? 'text-gray-900 dark:text-gray-50' : 'text-gray-700 dark:text-gray-200'}>
        {nome}
        {nota && <span className="block text-xs text-gray-500 dark:text-gray-400">{nota}</span>}
      </dt>
      <dd className={`shrink-0 tabular-nums ${total ? '' : 'font-medium'} ${cor}`}>{mostrar(valor)}</dd>
    </div>
  )
}
