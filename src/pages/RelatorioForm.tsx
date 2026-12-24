import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Banknote,
  Bike,
  Camera,
  CheckCircle2,
  Coffee,
  CupSoda,
  Gift,
  Image as ImageIcon,
  ImagePlus,
  Images,
  Info,
  Loader2,
  Printer,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import {
  adaptadorRelatorio,
  buscarIdRelatorioPorData,
  buscarRegistroRelatorio,
  excluirRelatorio,
} from '../lib/relatorioService'
import { listarFechamentos } from '../lib/fechamentoService'
import { carregarPdf, DICA_PAPEL_80MM } from '../lib/pdfSobDemanda'
import { mensagemErro } from '../lib/erros'
import { comMarmitasDoRelatorio, formatarMoeda, totalMarmitas } from '../lib/calculations'
import ContadorPratos from '../components/ContadorPratos'
import { BotaoExcluir, CaixaErro } from '../components/Avisos'
import { dataValida } from '../lib/vales'
import { listarFuncionarios } from '../lib/funcionarioService'
import { buscarAcerto } from '../lib/acertoService'
import { listarValesDoDia } from '../lib/valeService'
import type { Funcionario } from '../types/fechamento'
import { useSincronia } from '../lib/useSincronia'
import { useAtualizarAoVoltar, useEsquecerAvisoDaNavegacao } from '../lib/useAtualizarAoVoltar'
import { levarParaOutroDia, type RegistroBanco } from '../lib/sincronia'
import { localNavegador } from '../lib/sincroniaSupabase'
import { chaveRelatorioDoDia, DOC_RELATORIO } from '../lib/documentos'
import { legadoRelatorio } from '../lib/rascunhosLegados'
import { ehReferenciaFoto, type ConteudoRelatorio } from '../lib/mesclagem'
import { AvisosSincronia, LinhaSincronia } from '../components/StatusSincronia'
import Secao from '../components/Secao'
import SeletorFuncionarios from '../components/SeletorFuncionarios'
import ListaConsumo from '../components/ListaConsumo'
import SangriasRelatorio from '../components/SangriasRelatorio'
import { resumoSangrias } from '../lib/sangrias'
import EstoqueForm from '../components/EstoqueForm'
import type { ConsumoItem, EstoqueSnapshot, Fechamento, MarmitaItem, Sangria, Turno, Vale } from '../types/fechamento'
import { diaDaSemana, formatarDataBr } from '../lib/datas'
import { useAuth } from '../lib/auth'
import { diaDoTurno, DO_TURNO, parametroTurno, turnoDoFormulario } from '../lib/turno'
import EscolhaResponsavel from '../components/EscolhaResponsavel'
import NotaMadrugada from '../components/NotaMadrugada'
import { SeloManha } from '../components/ui'

const ESTOQUE_VAZIO: EstoqueSnapshot = { itens: [] }

/** Foto pronta para o PDF (a que ainda está chegando do outro aparelho fica de fora). */
const fotoParaPdf = (v: string | null) => (v && !ehReferenciaFoto(v) ? v : null)

export default function RelatorioForm() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const editando = Boolean(id)

  // Turno: a noite. O dono ainda abre dias antigos da manhã (pelo link do histórico). Editando: o do relatório.
  const { papel } = useAuth()
  const [turno, setTurno] = useState<Turno>(() => turnoDoFormulario(papel, searchParams.get('turno')))
  const noite = turno === 'noite'
  // Muda sozinho quando o dia vira, mas só se não há nada digitado sem salvar (senão a tela esvaziaria).
  const [diaPadrao, setDiaPadrao] = useState(() => diaDoTurno(turno))
  // Relatório novo: o dia vem do link (ou é o do turno). Cada dia tem um rascunho só, o mesmo no PC e no celular.
  const dataUrl = searchParams.get('data')
  const diaDoLink = dataUrl && dataValida(dataUrl) ? dataUrl : diaPadrao
  const [data, setData] = useState(diaDoLink)
  const [aberturaCaixa, setAberturaCaixa] = useState(0)
  const [fechamentoCaixa, setFechamentoCaixa] = useState(0)
  const [quantidadeVendida, setQuantidadeVendida] = useState(0)
  const [marmitas, setMarmitas] = useState<MarmitaItem[]>([])
  const [estragou, setEstragou] = useState<string[]>([])
  const [funcionariosQueComeram, setFuncionariosQueComeram] = useState<string[]>([])
  const [consumoLojaMensal, setConsumoLojaMensal] = useState<ConsumoItem[]>([])
  const [consumoLojaMotoboys, setConsumoLojaMotoboys] = useState<ConsumoItem[]>([])
  const [cortesiaClientes, setCortesiaClientes] = useState<ConsumoItem[]>([])
  const [sangrias, setSangrias] = useState<Sangria[]>([])
  const [estoqueQuente, setEstoqueQuente] = useState<EstoqueSnapshot>(ESTOQUE_VAZIO)
  const [imagem1, setImagem1] = useState<string | null>(null)
  const [imagem2, setImagem2] = useState<string | null>(null)
  const [responsavel, setResponsavel] = useState('')
  // Mexeu no nome aqui: não volta sozinho para o de quem fechou o caixa enquanto escreve outro.
  const [nomeMexido, setNomeMexido] = useState(false)
  const [faltaNome, setFaltaNome] = useState(false)

  // Edição: busca o relatório salvo primeiro (para saber de que dia ele é).
  const [registro, setRegistro] = useState<RegistroBanco<ConteudoRelatorio> | null>(null)
  const [carregando, setCarregando] = useState(editando)
  const [erroCarregar, setErroCarregar] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [processando, setProcessando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const salvandoRef = useRef(false)
  const alertasRef = useRef<HTMLDivElement>(null)
  const responsavelRef = useRef<HTMLDivElement>(null)
  const [funcionarios, setFuncionarios] = useState<Funcionario[] | undefined>(undefined)
  const [acertoFechado, setAcertoFechado] = useState<{ mes: string; fechado: boolean } | null>(null)

  useEffect(() => {
    if (!id) return
    let ativo = true
    buscarRegistroRelatorio(id)
      .then((r) => {
        if (!ativo) return
        setTurno(r.turno)
        setRegistro(r)
      })
      .catch((e) => ativo && setErroCarregar(mensagemErro(e, 'Erro ao carregar o relatório.')))
      .finally(() => ativo && setCarregando(false))
    return () => {
      ativo = false
    }
  }, [id])

  useEffect(() => {
    listarFuncionarios({ incluirInativos: true })
      .then(setFuncionarios)
      .catch(() => setFuncionarios(undefined))
  }, [])

  const mesDoRelatorio = dataValida(data) ? data.slice(0, 7) : null
  useEffect(() => {
    if (!mesDoRelatorio) return
    let ativo = true
    buscarAcerto(mesDoRelatorio)
      .then((a) => ativo && setAcertoFechado({ mes: mesDoRelatorio, fechado: Boolean(a) }))
      .catch(() => ativo && setAcertoFechado({ mes: mesDoRelatorio, fechado: false }))
    return () => {
      ativo = false
    }
  }, [mesDoRelatorio])
  const consumoTravado = acertoFechado?.mes === mesDoRelatorio && acertoFechado?.fechado === true

  // Sincronia com o outro aparelho (rascunho do dia na nuvem + relatório salvo).
  const dataDocumento = editando ? (registro?.data ?? null) : diaDoLink
  const conteudo: ConteudoRelatorio = {
    data,
    aberturaCaixa,
    fechamentoCaixa,
    quantidadeVendida,
    marmitas,
    estragou,
    funcionariosQueComeram,
    consumoLojaMensal,
    consumoLojaMotoboys,
    cortesiaClientes,
    sangrias,
    estoqueQuente,
    imagem1,
    imagem2,
    responsavel,
  }
  const aplicar = useCallback((c: ConteudoRelatorio) => {
    setData(c.data)
    setAberturaCaixa(c.aberturaCaixa)
    setFechamentoCaixa(c.fechamentoCaixa)
    setQuantidadeVendida(c.quantidadeVendida)
    setMarmitas(c.marmitas)
    setEstragou(c.estragou)
    setFuncionariosQueComeram(c.funcionariosQueComeram)
    setConsumoLojaMensal(c.consumoLojaMensal)
    setConsumoLojaMotoboys(c.consumoLojaMotoboys)
    setCortesiaClientes(c.cortesiaClientes)
    setSangrias(c.sangrias)
    setEstoqueQuente(c.estoqueQuente)
    setImagem1(c.imagem1)
    setImagem2(c.imagem2)
    setResponsavel(c.responsavel)
  }, [])
  const sinc = useSincronia<ConteudoRelatorio>({
    chave: dataDocumento && !erroCarregar ? chaveRelatorioDoDia(dataDocumento, turno) : null,
    dataDocumento: dataDocumento ?? diaDoLink,
    tipo: DOC_RELATORIO,
    // Acerto do mês fechado: o consumo de funcionários não é regravado.
    banco: adaptadorRelatorio({ manterConsumoFuncionarios: consumoTravado, turno }),
    conteudo,
    aplicar,
    registro: editando ? registro : undefined,
    // Rascunhos do formato antigo só existiam no turno da manhã.
    legado: () => (turno === 'manha' ? legadoRelatorio(id, dataDocumento ?? diaDoLink) : null),
  })
  const idRegistro = id ?? sinc.estado.banco?.id ?? null
  const jaSalvo = Boolean(sinc.estado.banco)
  // Tela que ficou aberta de um dia para o outro: passa para o dia novo só se não há nada sem salvar.
  useAtualizarAoVoltar(() => {
    const dia = diaDoTurno(turno)
    if (!editando && dia !== diaPadrao && sinc.estado.pronto && !sinc.estado.pendente) setDiaPadrao(dia)
  }, 15_000)

  // Abertura, suprimento e fechamento do dinheiro vêm do fechamento do caixa do mesmo dia
  // (não se digita de novo aqui).
  // undefined = buscando; null = não há fechamento salvo nesse dia.
  const [fechamentoDoDia, setFechamentoDoDia] = useState<{ data: string; f: Fechamento | null; erro?: boolean } | undefined>(undefined)
  // Muda para buscar de novo (ao voltar para a tela e de tempos em tempos: o fechamento pode ser feito no outro aparelho).
  const [versaoDia, setVersaoDia] = useState(0)
  useAtualizarAoVoltar(() => setVersaoDia((v) => v + 1), 20_000)
  useEffect(() => {
    if (!dataValida(data)) return
    let ativo = true
    listarFechamentos({ dataInicio: data, dataFim: data })
      .then((lista) => ativo && setFechamentoDoDia({ data, f: lista.find((x) => x.turno === turno) ?? null }))
      .catch(() => ativo && setFechamentoDoDia((atual) => (atual?.data === data && atual.f ? atual : { data, f: null, erro: true })))
    return () => {
      ativo = false
    }
  }, [data, versaoDia, turno])
  const fechamentoAtual = fechamentoDoDia?.data === data ? fechamentoDoDia : undefined
  const fDia = fechamentoAtual?.f ?? null
  // Com fechamento no dia, vale o dele. Sem fechamento, fica o que já estava salvo no relatório (relatórios antigos).
  const aberturaDoDia = fDia ? fDia.lc.dinheiroAbertura : aberturaCaixa
  const fechamentoDoDiaValor = fDia ? fDia.lc.dinheiroFechamento : fechamentoCaixa

  // Quem fez o relatório: quem fechou o caixa, a não ser que escolham outro nome aqui.
  const quemFez = responsavel || (nomeMexido ? '' : (fDia?.responsavel ?? ''))

  // Dias antigos: as marmitas foram contadas no fechamento (antes da contagem passar para cá).
  const marmitasNoFechamento = marmitas.length === 0 && fDia ? totalMarmitas(fDia.marmitas) : 0

  // Edição com a data trocada: já existe outro relatório nesse dia? Avisa antes de salvar.
  const [outroNaData, setOutroNaData] = useState<{ data: string; id: string | null } | null>(null)
  const dataMudou = editando && Boolean(registro) && data !== registro?.data
  useEffect(() => {
    if (!dataMudou || !dataValida(data)) return
    let ativo = true
    buscarIdRelatorioPorData(data, id, turno)
      .then((outro) => ativo && setOutroNaData({ data, id: outro }))
      .catch(() => undefined)
    return () => {
      ativo = false
    }
  }, [data, dataMudou, id, turno])
  const outroId = dataMudou && outroNaData?.data === data ? outroNaData.id : null

  // Vales do dia: são sangrias (saem do caixa) e ficam na tabela de vales (acerto do mês).
  const [valesDoDia, setValesDoDia] = useState<{ data: string; vales: Vale[] | null; erro?: string } | undefined>(undefined)
  const [versaoVales, setVersaoVales] = useState(0)
  useEffect(() => {
    if (!dataValida(data)) return
    let ativo = true
    listarValesDoDia(data, turno)
      .then((vales) => ativo && setValesDoDia({ data, vales }))
      .catch((e) =>
        ativo &&
        setValesDoDia((atual) =>
          atual?.data === data && atual.vales?.length ? atual : { data, vales: [], erro: mensagemErro(e, 'Não consegui carregar os vales do dia.') },
        ),
      )
    return () => {
      ativo = false
    }
  }, [data, versaoVales, versaoDia, turno])
  const valesAtuais = valesDoDia?.data === data ? valesDoDia : undefined

  /** Vales do dia na hora de gerar PDF/impressão (busca de novo para não perder nenhum). */
  async function valesParaPdf(dia: string): Promise<Vale[]> {
    try {
      return await listarValesDoDia(dia, turno)
    } catch {
      return valesAtuais?.vales ?? []
    }
  }

  /** Valores que vêm do fechamento do dia (quem fechou, abertura, fechamento do dinheiro, marmitas). */
  function comValoresDoFechamento(c: ConteudoRelatorio): ConteudoRelatorio {
    return {
      ...c,
      aberturaCaixa: fDia ? fDia.lc.dinheiroAbertura : c.aberturaCaixa,
      fechamentoCaixa: fDia ? fDia.lc.dinheiroFechamento : c.fechamentoCaixa,
      responsavel: c.responsavel.trim() || fDia?.responsavel || '',
      // Marmitas: as contadas aqui; dias antigos, as contadas no fechamento.
      quantidadeVendida:
        c.marmitas.length > 0 ? totalMarmitas(c.marmitas) : fDia && fDia.marmitas.length > 0 ? totalMarmitas(fDia.marmitas) : c.quantidadeVendida,
    }
  }

  function mostrarAlertas() {
    requestAnimationFrame(() => alertasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
  }

  /** Relatório novo: trocar a data abre o relatório daquele dia (levando junto o que foi preenchido aqui). */
  async function trocarDia(dia: string) {
    if (!dataValida(dia) || dia > diaDoTurno(turno) || dia === dataDocumento) return
    let levar = !jaSalvo && sinc.estado.pendente
    if (levar) {
      try {
        // Se o outro dia já tem relatório salvo, abre ele e deixa o que foi preenchido guardado neste dia.
        levar = !(await buscarIdRelatorioPorData(dia, undefined, turno))
      } catch {
        levar = false
      }
    }
    if (levar) {
      levarParaOutroDia(localNavegador, DOC_RELATORIO, chaveRelatorioDoDia(dia, turno), dia, conteudo)
      await sinc.descartar()
    }
    navigate(`/relatorios/novo?data=${dia}${parametroTurno(turno)}`, { replace: true })
  }

  async function salvar() {
    if (salvandoRef.current) return
    setErro(null)
    setInfo(null)
    if (!dataValida(data)) {
      setErro('Informe uma data válida.')
      mostrarAlertas()
      return
    }
    // Relatório novo precisa do nome (os antigos, já salvos sem nome, continuam podendo ser corrigidos).
    if (!jaSalvo && !quemFez.trim()) {
      setFaltaNome(true)
      requestAnimationFrame(() => responsavelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      return
    }
    if (sangrias.some((s) => s.valor > 0 && !s.motivo.trim())) {
      setErro('Toda sangria (compra, pagamento ou PIX) com valor precisa ter um motivo escrito.')
      mostrarAlertas()
      return
    }
    if (outroId) {
      setErro(`Já existe um relatório ${DO_TURNO[turno]} de ${formatarDataBr(data)}. Troque a data ou abra o relatório desse dia.`)
      mostrarAlertas()
      return
    }
    salvandoRef.current = true
    setSalvando(true)
    try {
      // Junta com o que o outro aparelho fez e grava só se ninguém gravou no meio.
      const r = await sinc.salvar(comValoresDoFechamento)
      const aviso = textoJuntou(r.juntou, r.conflitos)
      if (!editando) {
        navigate(`/relatorios/${r.registro.id}`, { replace: true, state: { salvo: true, aviso } })
      } else {
        setInfo(`Relatório salvo.${aviso ? ` ${aviso}` : ''}`)
        mostrarAlertas()
      }
    } catch (e) {
      setErro(mensagemErro(e, 'Erro ao salvar o relatório.'))
      mostrarAlertas()
    } finally {
      salvandoRef.current = false
      setSalvando(false)
    }
  }

  /** Fechamento(s) do mesmo dia e turno deste relatório (vão juntos no PDF). */
  async function buscarFechamentosDoDia(dia: string): Promise<Fechamento[]> {
    return (await listarFechamentos({ dataInicio: dia, dataFim: dia })).filter((f) => f.turno === turno)
  }

  /** Relatório do jeito que está agora (já com o que chegou do outro aparelho), para PDF e impressão. */
  async function relatorioAtual() {
    const c = comValoresDoFechamento(await sinc.conteudoAtualizado())
    return { c, relatorio: { id: idRegistro ?? '', turno, ...c, imagem1: fotoParaPdf(c.imagem1), imagem2: fotoParaPdf(c.imagem2), createdAt: '', updatedAt: '' } }
  }

  async function imprimir() {
    setErro(null)
    setProcessando(true)
    try {
      const { c, relatorio } = await relatorioAtual()
      const [doDia, pdf, vales] = await Promise.all([buscarFechamentosDoDia(c.data), carregarPdf(), valesParaPdf(c.data)])
      const fechamentos = comMarmitasDoRelatorio(doDia, [c])
      pdf.imprimirDiaCompleto({ relatorio, fechamentos, vales })
      // Com papel "Carta"/A4 a impressora térmica solta uma folha inteira de papel em branco.
      setInfo(DICA_PAPEL_80MM)
    } catch (e) {
      setErro(mensagemErro(e, 'Erro ao gerar a impressão.'))
      mostrarAlertas()
    } finally {
      setProcessando(false)
    }
  }

  async function baixarPdfWhatsApp() {
    setErro(null)
    setProcessando(true)
    try {
      const { c, relatorio } = await relatorioAtual()
      // Foto tirada no outro aparelho que ainda está chegando: não gera o PDF sem ela.
      if ([c.imagem1, c.imagem2].some((v) => v && ehReferenciaFoto(v))) {
        setErro('Uma foto que veio do outro aparelho ainda está chegando. Espere uns segundos (até ela aparecer em Anexos) e toque em PDF WhatsApp de novo.')
        mostrarAlertas()
        return
      }
      const [doDia, pdf] = await Promise.all([buscarFechamentosDoDia(c.data), carregarPdf()])
      const fechamentos = comMarmitasDoRelatorio(doDia, [c])
      const vales = await valesParaPdf(c.data)
      const resultado = await pdf.gerarPdfWhatsApp({
        relatorio,
        fechamentos,
        vales,
        imagens: [relatorio.imagem1, relatorio.imagem2],
        compartilhar: true,
      })
      if (resultado === 'baixado') setInfo('PDF baixado. Agora é só anexar no WhatsApp.')
    } catch (e) {
      setErro(mensagemErro(e, 'Erro ao gerar o PDF.'))
      mostrarAlertas()
    } finally {
      setProcessando(false)
    }
  }

  // "Relatório salvo." vindo da navegação não volta ao recarregar a página.
  useEsquecerAvisoDaNavegacao(Boolean((location.state as { salvo?: boolean } | null)?.salvo))

  const descartarAlteracoes = useCallback(async () => {
    await sinc.descartar()
    window.location.reload()
  }, [sinc])

  if (carregando || (!erroCarregar && !sinc.estado.pronto)) {
    return <div className="max-w-2xl mx-auto p-4 text-sm text-gray-400 dark:text-gray-500">Carregando...</div>
  }
  if (erroCarregar) {
    return (
      <div className="max-w-2xl mx-auto p-4 space-y-3">
        <Link to="/relatorios" className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-gray-900 px-3 py-1.5 text-sm font-semibold text-gray-700 dark:text-gray-200 shadow-sm hover:bg-gray-50 dark:hover:bg-gray-800">
          ← Voltar aos relatórios
        </Link>
        <CaixaErro>{erroCarregar}</CaixaErro>
      </div>
    )
  }

  const estadoNavegacao = location.state as { salvo?: boolean; aviso?: string } | null
  const recemCriado = Boolean(estadoNavegacao?.salvo)
  const semana = diaDaSemana(data)

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-3 pb-44">
      <Link to="/relatorios" className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-gray-900 px-3 py-1.5 text-sm font-semibold text-gray-700 dark:text-gray-200 shadow-sm hover:bg-gray-50 dark:hover:bg-gray-800">
        ← Voltar aos relatórios
      </Link>
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-gray-50">
          {editando || jaSalvo
            ? `Relatório ${DO_TURNO[turno]} de ${formatarDataBr(data)}`
            : `Novo relatório ${DO_TURNO[turno]}`}
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Preencha só o que aconteceu. O que ficar vazio não sai no PDF.
        </p>
      </header>

      {recemCriado && !info && (
        <div role="status" className="flex items-start gap-2 rounded-xl bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-900/70 px-4 py-3 text-sm text-green-800 dark:text-green-300">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> Relatório salvo.{estadoNavegacao?.aviso ? ` ${estadoNavegacao.aviso}` : ''}
        </div>
      )}

      <AvisosSincronia estado={sinc.estado} nome="relatório" onFecharChegou={sinc.limparAviso} onDescartar={descartarAlteracoes} />

      <section className="rounded-2xl bg-white dark:bg-gray-900 shadow-sm p-4 space-y-3">
        {turno === 'manha' && <SeloManha />}
        <label className="flex flex-col gap-1">
          <span className="text-[13px] font-medium text-gray-600 dark:text-gray-300">Data</span>
          <div className="flex items-center gap-3">
            <input
              type="date"
              required
              max={diaDoTurno(turno)}
              className="rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent px-3 py-2 text-sm outline-none focus:border-marca-500 dark:focus:border-marca-500"
              value={data}
              onChange={(e) => (editando ? setData(e.target.value) : void trocarDia(e.target.value))}
            />
            {semana && <span className="text-sm text-gray-400 dark:text-gray-500">{semana}</span>}
          </div>
        </label>
        <NotaMadrugada turno={turno} data={data} />
        {!editando && jaSalvo && idRegistro && (
          <p className="flex gap-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900/70 px-3.5 py-2.5 text-sm text-sky-900 dark:text-sky-200">
            <Info size={16} className="shrink-0 mt-0.5" />
            <span>
              Este dia já tem relatório {DO_TURNO[turno]} salvo (antes ou no outro aparelho): você está continuando ele. O
              que mudar aqui é juntado quando salvar.
            </span>
          </p>
        )}
        {outroId && (
          <p role="alert" className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 px-3.5 py-2.5 text-sm text-amber-900 dark:text-amber-200">
            Já existe um relatório {DO_TURNO[turno]} de {formatarDataBr(data)}.{' '}
            <Link to={`/relatorios/${outroId}`} className="font-semibold underline">
              Abrir o relatório
            </Link>{' '}
            ou troque a data acima.
          </p>
        )}
        <div ref={responsavelRef} className="scroll-mt-24">
          <EscolhaResponsavel
            titulo="Quem está fazendo o relatório?"
            value={quemFez}
            onChange={(nome) => {
              setResponsavel(nome)
              setNomeMexido(true)
              setFaltaNome(false)
            }}
            erro={faltaNome ? 'Toque no nome de quem está fazendo o relatório e salve de novo.' : null}
            nota={fDia?.responsavel && quemFez === fDia.responsavel ? 'É quem fechou o caixa. Foi outra pessoa? Toque no nome dela.' : undefined}
          />
        </div>
        <div className="rounded-xl bg-gray-50 dark:bg-gray-800/60 px-3.5 py-3 space-y-2" aria-label="Dados do fechamento do dia">
          <p className="text-[13px] font-medium text-gray-600 dark:text-gray-300">Do fechamento {DO_TURNO[turno]}</p>
          {!fechamentoAtual ? (
            <p className="text-sm text-gray-400 dark:text-gray-500">Buscando o fechamento do dia...</p>
          ) : fDia ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">Abertura</p>
                  <p className="text-base font-semibold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(aberturaDoDia)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">Suprimento</p>
                  <p className="text-base font-semibold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(fDia.suprimento)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">Fechamento</p>
                  <p className="text-base font-semibold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(fechamentoDoDiaValor)}</p>
                </div>
              </div>
              {fDia.suprimento > 0 && fDia.suprimentoObs && (
                <p className="text-[11px] text-gray-600 dark:text-gray-300">Suprimento: {fDia.suprimentoObs}</p>
              )}
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Vem do fechamento do caixa deste dia, sem precisar digitar de novo. Para mudar,{' '}
                <Link to={`/fechamento/${fDia.id}`} className="font-semibold underline">
                  abra o fechamento
                </Link>
                .
              </p>
            </>
          ) : (
            <>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                {fechamentoAtual.erro
                  ? 'Não consegui buscar o fechamento do dia agora (sem internet?).'
                  : `Ainda não há fechamento ${DO_TURNO[turno]} em ${formatarDataBr(data)}.`}{' '}
                A abertura, o suprimento e o fechamento do dinheiro vêm de lá automaticamente.
              </p>
              {!fechamentoAtual.erro && (
                <Link to={`/novo?data=${data}${parametroTurno(turno)}`} className="inline-block text-sm font-semibold text-gray-900 dark:text-gray-100 underline">
                  Fazer o fechamento {DO_TURNO[turno]}
                </Link>
              )}
              {/* Relatórios antigos tinham esses valores digitados aqui (antes de virem do fechamento). */}
              {(aberturaCaixa > 0 || fechamentoCaixa > 0 || (quantidadeVendida > 0 && marmitas.length === 0)) && (
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  Anotado antes neste relatório: abertura {formatarMoeda(aberturaCaixa)} · fechamento {formatarMoeda(fechamentoCaixa)}
                  {marmitas.length === 0 && ` · ${quantidadeVendida} marmitas`}.
                </p>
              )}
            </>
          )}
        </div>
      </section>

      {/* Marmitas: só nos dias antigos da manhã (à noite vendem hambúrguer e ninguém conta). */}
      {!noite && (
        <>
          <TituloGrupo>Vendas</TituloGrupo>
          <Secao
            titulo="Marmitas vendidas"
            icone={UtensilsCrossed}
            resumo={totalMarmitas(marmitas) > 0 ? `${totalMarmitas(marmitas)} marmita(s)` : 'Nenhuma contada'}
            ajuda="Toque no + de cada prato vendido. Dá para ir contando durante o dia, no PC ou no celular (os dois somam)."
          >
            {marmitasNoFechamento > 0 && (
              <p className="rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/70 px-3 py-2 text-xs text-blue-900 dark:text-blue-200">
                Neste dia as marmitas foram contadas no fechamento do caixa: {marmitasNoFechamento}. É esse número que vale enquanto
                não contar aqui.
              </p>
            )}
            <ContadorPratos value={marmitas} onChange={setMarmitas} />
          </Secao>
        </>
      )}

      <TituloGrupo>Ocorrências do dia</TituloGrupo>
      {!noite && (
        <Secao
          titulo="Funcionários que comeram"
          icone={Users}
          resumo={funcionariosQueComeram.length > 0 ? funcionariosQueComeram.join(', ') : 'Nenhum'}
          ajuda="Toque no nome de quem comeu na loja hoje."
        >
          <SeletorFuncionarios value={funcionariosQueComeram} onChange={setFuncionariosQueComeram} />
        </Secao>
      )}

      <Secao
        titulo="Consumo de funcionários"
        icone={Coffee}
        resumo={`${consumoLojaMensal.length > 0 ? `${consumoLojaMensal.length} lançamento(s) · ${formatarMoeda(somarConsumo(consumoLojaMensal))}` : 'Nenhum'}${consumoTravado ? ' · acerto fechado' : ''}`}
        ajuda="O que o funcionário consumiu na loja. Entra no Acerto do mês e é descontado do salário."
      >
        {consumoTravado && (
          <p className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            O acerto deste mês já foi fechado: o consumo de funcionários está travado. Para corrigir, reabra o acerto em
            Vales → Acerto do mês.
          </p>
        )}
        <ListaConsumo
          value={consumoLojaMensal}
          onChange={setConsumoLojaMensal}
          placeholderPessoa="Funcionário"
          funcionarios={funcionarios}
          travado={consumoTravado}
        />
      </Secao>

      <Secao
        titulo="Consumo dos motoboys"
        icone={Bike}
        resumo={consumoLojaMotoboys.length > 0 ? `${consumoLojaMotoboys.length} lançamento(s) · ${formatarMoeda(somarConsumo(consumoLojaMotoboys))}` : 'Nenhum'}
        ajuda="O que os motoboys consumiram."
      >
        <ListaConsumo value={consumoLojaMotoboys} onChange={setConsumoLojaMotoboys} placeholderPessoa="Motoboy" />
      </Secao>

      <Secao
        titulo="Cortesia a clientes"
        icone={Gift}
        resumo={cortesiaClientes.length > 0 ? `${cortesiaClientes.length} lançamento(s) · ${formatarMoeda(somarConsumo(cortesiaClientes))}` : 'Nenhuma'}
        ajuda="O que foi dado de cortesia a clientes."
      >
        <ListaConsumo value={cortesiaClientes} onChange={setCortesiaClientes} placeholderPessoa="Cliente" />
      </Secao>

      <TituloGrupo>Dinheiro que saiu</TituloGrupo>
      <Secao
        titulo="Sangrias e vales"
        icone={Banknote}
        resumo={resumoSecaoSangrias(sangrias, valesAtuais?.vales ?? [])}
        alerta={sangrias.some((s) => s.valor > 0 && !s.motivo.trim())}
        ajuda="Compras, pagamentos e vales pagos com dinheiro do caixa entram no total de sangrias. Compras no PIX do patrão ficam só registradas. Não mexem no Total LC."
      >
        <SangriasRelatorio
          value={sangrias}
          onChange={setSangrias}
          data={data}
          turno={turno}
          vales={valesAtuais ? valesAtuais.vales : dataValida(data) ? null : []}
          erroVales={valesAtuais?.erro}
          onValesMudou={({ lancado, excluidoId }) => {
            // Atualiza na hora (lista e total) e depois confere de novo com o banco.
            setValesDoDia((atual) =>
              atual && atual.vales
                ? {
                    ...atual,
                    vales: [...atual.vales.filter((v) => v.id !== excluidoId && v.id !== lancado?.id), ...(lancado ? [lancado] : [])],
                  }
                : atual,
            )
            setVersaoVales((v) => v + 1)
          }}
        />
      </Secao>

      <TituloGrupo>Estoque e prints</TituloGrupo>
      <Secao
        titulo="Estoque quente"
        icone={CupSoda}
        resumo={resumoEstoque(estoqueQuente)}
        ajuda="Quantidade de cada bebida/produto contada agora."
      >
        <EstoqueForm value={estoqueQuente} onChange={setEstoqueQuente} />
      </Secao>

      <Secao
        titulo="Anexos (PDF WhatsApp)"
        icone={ImageIcon}
        resumo={[imagem1, imagem2].some(Boolean) ? `${[imagem1, imagem2].filter(Boolean).length} de 2 fotos` : 'Nenhuma foto'}
        ajuda="Os 2 prints ou fotos que você manda por fora todo dia: tire a foto na hora ou escolha da galeria. Entram como páginas extras só no PDF para WhatsApp."
      >
        <div className="grid grid-cols-2 gap-3">
          <AnexoImagem valor={imagem1} onChange={setImagem1} label="Print 1" onErro={setErro} />
          <AnexoImagem valor={imagem2} onChange={setImagem2} label="Print 2" onErro={setErro} />
        </div>
      </Secao>

      <div ref={alertasRef} className="space-y-3 scroll-mb-44">
        {info && (
          <div role="status" className="flex items-start gap-2 rounded-xl bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-900/70 px-4 py-3 text-sm text-green-800 dark:text-green-300">
            <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> {info}
          </div>
        )}
        {erro && (
          <CaixaErro>
            {erro}{' '}
            {outroId && (
              <Link to={`/relatorios/${outroId}`} className="font-semibold underline">
                Abrir o relatório existente
              </Link>
            )}
          </CaixaErro>
        )}
      </div>

      {/* Excluir é só do dono (o banco também não deixa o login da noite excluir). */}
      {idRegistro && papel !== 'noite' && (
        <div className="pt-2 flex">
          <BotaoExcluir
            rotulo="Excluir relatório"
            descricao={`Excluir o relatório de ${formatarDataBr(data)}? Os prints anexados também são apagados.`}
            onExcluir={async () => {
              try {
                await excluirRelatorio(idRegistro)
              } catch (e) {
                throw new Error(mensagemErro(e, 'Não foi possível excluir.'))
              }
              sinc.esquecer()
              navigate('/relatorios', { replace: true })
            }}
          />
        </div>
      )}

      <div className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom))] left-0 right-0 z-10 bg-white/95 dark:bg-gray-900/95 backdrop-blur border-t border-gray-100 dark:border-gray-800 p-3">
        <div className="max-w-2xl mx-auto px-1 pb-1.5 min-h-[1rem]">
          <LinhaSincronia estado={sinc.estado} />
        </div>
        <div className="max-w-2xl mx-auto flex gap-2">
          <button
            type="button"
            onClick={imprimir}
            disabled={processando}
            title="PDF para impressora térmica (80mm)"
            className="shrink-0 flex flex-col items-center justify-center gap-0.5 rounded-xl bg-gray-100 dark:bg-gray-800 px-3 text-[10px] font-medium text-gray-700 dark:text-gray-300 disabled:opacity-50"
          >
            <Printer size={16} />
            Impressão
          </button>
          <button
            type="button"
            onClick={baixarPdfWhatsApp}
            disabled={processando}
            title="PDF completo para enviar no WhatsApp"
            className="flex-1 rounded-xl bg-gray-100 dark:bg-gray-800 py-3 text-sm font-semibold text-gray-700 dark:text-gray-300 disabled:opacity-50"
          >
            {processando ? 'Gerando...' : 'PDF WhatsApp'}
          </button>
          <button
            type="button"
            disabled={salvando}
            onClick={salvar}
            className="flex-1 rounded-xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>
    </div>
  )
}

function lerComoBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

/** Redimensiona/comprime a imagem (canvas) antes de guardar, pra não pesar no banco. */
function comprimirImagem(dataUrl: string, larguraMaxima = 1400, qualidade = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      // Limita a largura e também a altura (foto de celular em pé é bem alta).
      const alturaMaxima = Math.round(larguraMaxima * 1.45)
      const escala = Math.min(larguraMaxima / img.naturalWidth, alturaMaxima / img.naturalHeight, 1)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.naturalWidth * escala)
      canvas.height = Math.round(img.naturalHeight * escala)
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(dataUrl)
        return
      }
      // JPEG não tem transparência: sem fundo branco, partes transparentes do print ficariam pretas.
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', qualidade))
    }
    img.onerror = reject
    img.src = dataUrl
  })
}

const LIMITE_IMAGEM = 3_500_000 // caracteres do base64 (~2,6 MB)

function AnexoImagem({
  valor,
  onChange,
  label,
  onErro,
}: {
  valor: string | null
  onChange: (dataUrl: string | null) => void
  label: string
  onErro: (mensagem: string) => void
}) {
  const [carregando, setCarregando] = useState(false)

  async function selecionar(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      onErro('Escolha um arquivo de imagem (foto ou print).')
      return
    }
    setCarregando(true)
    try {
      const dataUrl = await lerComoBase64(file)
      let comprimida = await comprimirImagem(dataUrl)
      if (comprimida.length > LIMITE_IMAGEM) comprimida = await comprimirImagem(dataUrl, 1000, 0.7)
      if (comprimida.length > LIMITE_IMAGEM) {
        onErro('Imagem grande demais mesmo depois de comprimir. Tire um print menor.')
        return
      }
      onChange(comprimida)
    } catch {
      onErro('Não consegui abrir essa imagem. Tente outro formato (JPG ou PNG) ou tire um print da tela.')
    } finally {
      setCarregando(false)
    }
  }

  if (valor && ehReferenciaFoto(valor)) {
    return (
      <div className="relative flex flex-col items-center justify-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 aspect-square p-2 text-center text-xs text-gray-500 dark:text-gray-400">
        <Loader2 size={18} className="animate-spin" />
        Recebendo a foto do outro aparelho...
        <button
          type="button"
          onClick={() => onChange(null)}
          className="absolute top-1.5 right-1.5 rounded-full bg-black/70 p-1.5 text-white"
          aria-label={`Remover ${label}`}
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  if (valor) {
    return (
      <div className="relative rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 aspect-square">
        <img src={valor} alt={label} className="w-full h-full object-cover" />
        <button
          type="button"
          onClick={() => onChange(null)}
          className="absolute top-1.5 right-1.5 rounded-full bg-black/70 p-1.5 text-white"
          aria-label={`Remover ${label}`}
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  const aoEscolher = (e: ChangeEvent<HTMLInputElement>) => {
    selecionar(e.target.files?.[0])
    e.target.value = '' // permite escolher a mesma foto de novo
  }
  const botao =
    'flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold cursor-pointer select-none has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gray-400'

  return (
    <div className="flex flex-col justify-center gap-2 aspect-square rounded-lg border border-dashed border-gray-300 dark:border-gray-700 p-2.5">
      <p className="flex items-center justify-center gap-1 text-xs text-gray-400 dark:text-gray-500">
        <ImagePlus size={14} /> {carregando ? 'Preparando a foto...' : label}
      </p>
      {/* No celular, "capture" abre a câmera direto (câmera de trás). */}
      <label className={`${botao} bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 text-white`}>
        <Camera size={15} /> Tirar foto
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={carregando}
          aria-label={`Tirar foto para o ${label}`}
          onChange={aoEscolher}
        />
      </label>
      <label className={`${botao} bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300`}>
        <Images size={15} /> Da galeria
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={carregando}
          aria-label={`Escolher ${label} da galeria`}
          onChange={aoEscolher}
        />
      </label>
    </div>
  )
}

/** Resumo da seção fechada: "Sangrias R$ 142,50 · 1 vale(s) · PIX R$ 80,00". */
function resumoSecaoSangrias(sangrias: Sangria[], vales: Vale[]): string {
  if (sangrias.length === 0 && vales.length === 0) return 'Nenhuma'
  const r = resumoSangrias(sangrias, vales)
  const partes = [`Sangrias ${formatarMoeda(r.totalSangrias)}`]
  if (r.vales.length > 0) partes.push(`${r.vales.length} vale(s)`)
  if (r.pix.length > 0) partes.push(`PIX ${formatarMoeda(r.totalPix)}`)
  if (sangrias.some((s) => s.valor > 0 && !s.motivo.trim())) partes.push('falta motivo')
  return partes.join(' · ')
}

/** "Juntei com o que veio do outro aparelho: Estoque, Print 1." */
function textoJuntou(juntou: string[], conflitos: string[]): string {
  const partes: string[] = []
  if (juntou.length > 0) partes.push(`Juntei com o que veio do outro aparelho: ${juntou.join(', ')}.`)
  if (conflitos.length > 0) partes.push(`Mudado nos dois aparelhos (ficou o deste): ${conflitos.join(', ')}.`)
  return partes.join(' ')
}

/** Título de um grupo de seções ("Vendas", "Ocorrências do dia"...). */
function TituloGrupo({ children }: { children: string }) {
  return <h2 className="titulo-bloco px-1 pt-3">{children}</h2>
}

function somarConsumo(itens: ConsumoItem[]): number {
  return Math.round(itens.reduce((a, c) => a + (Number(c.valor) || 0) * 100, 0)) / 100
}

function resumoEstoque(estoque: EstoqueSnapshot): string {
  const contados = estoque.itens.filter((i) => i.quantidade > 0).length
  return contados > 0 ? `${contados} produto(s) contado(s)` : 'Nada contado'
}
