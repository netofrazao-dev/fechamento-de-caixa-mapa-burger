import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Image as ImageIcon, Info, Printer } from 'lucide-react'
import CamposRelatorio from '../components/CamposRelatorio'
import DadosDoFechamento from '../components/DadosDoFechamento'
import EscolhaResponsavel from '../components/EscolhaResponsavel'
import MiniaturasPrints from '../components/MiniaturasPrints'
import NotaMadrugada from '../components/NotaMadrugada'
import Secao from '../components/Secao'
import { BotaoExcluir, CaixaErro } from '../components/Avisos'
import { AvisoConflitos, AvisosSincronia, LinhaSincronia } from '../components/StatusSincronia'
import { SeloManha } from '../components/ui'
import { useAuth } from '../lib/auth'
import { comMarmitasDoRelatorio, formatarMoeda, totalMarmitas } from '../lib/calculations'
import { diaDaSemana, formatarDataBr } from '../lib/datas'
import { chaveRelatorioDoDia, DOC_RELATORIO } from '../lib/documentos'
import { ErroAmigavel, mensagemErro } from '../lib/erros'
import { buscarPrintsDoFechamento, listarFechamentos } from '../lib/fechamentoService'
import { ehReferenciaFoto, textoJuntou } from '../lib/mesclagem'
import { comValoresDoFechamento, linkDaNoite, relatorioDoConteudo } from '../lib/noite'
import { carregarPdf, DICA_PAPEL_80MM } from '../lib/pdfSobDemanda'
import { listaDePrints, NOMES_ANTIGOS, printsAntigos, type PrintSalvo } from '../lib/prints'
import { buscarIdRelatorioPorData, excluirRelatorio } from '../lib/relatorioService'
import { sangriaSemMotivo } from '../lib/resumosRelatorio'
import { levarParaOutroDia } from '../lib/sincronia'
import { localNavegador } from '../lib/sincroniaSupabase'
import { diaDoTurno, DO_TURNO, hojeDaLoja, parametroTurno, turnoDoFormulario } from '../lib/turno'
import { useAtualizarAoVoltar, useEsquecerAvisoDaNavegacao } from '../lib/useAtualizarAoVoltar'
import { useFormRelatorio } from '../lib/useFormRelatorio'
import { usePrintsDoFechamento } from '../lib/usePrintsDoFechamento'
import { useProdutosEstoque } from '../lib/useProdutosEstoque'
import { dataValida } from '../lib/vales'
import type { Fechamento } from '../types/fechamento'

/** O botão laranja é sempre o próximo passo: Salvar e, com tudo salvo, PDF WhatsApp. */
const COR_PRINCIPAL = 'bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 text-white'
const COR_SECUNDARIA = 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'

/**
 * Relatório salvo (de qualquer dia) e dias antigos da manhã.
 * O relatório da noite de hoje é feito na tela da noite (pages/Noite.tsx).
 */
export default function RelatorioForm() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const editando = Boolean(id)

  const { papel } = useAuth()
  const turnoDoLink = turnoDoFormulario(papel, searchParams.get('turno'))
  // Muda sozinho quando o dia vira, mas só se não há nada digitado sem salvar (senão a tela esvaziaria).
  const [diaPadrao, setDiaPadrao] = useState(() => diaDoTurno(turnoDoLink))
  // Relatório novo: o dia vem do link (ou é o do turno). Cada dia tem um rascunho só, o mesmo no PC e no celular.
  const dataUrl = searchParams.get('data')
  const diaDoLink = dataUrl && dataValida(dataUrl) ? dataUrl : diaPadrao

  const form = useFormRelatorio({ id, dia: diaDoLink, turno: turnoDoLink })
  const { c, mudar, turno, registro, dataDocumento, sinc, jaSalvo, pronto, erroCarregar } = form
  const { data, marmitas, sangrias, responsavel, imagem1, imagem2, aberturaCaixa, fechamentoCaixa, quantidadeVendida } = c
  const noite = turno === 'noite'
  const produtos = useProdutosEstoque()
  const idRegistro = id ?? sinc.estado.banco?.id ?? null

  // Mexeu no nome aqui: não volta sozinho para o de quem fechou o caixa enquanto escreve outro.
  const [nomeMexido, setNomeMexido] = useState(false)
  const [faltaNome, setFaltaNome] = useState(false)
  const [trocarNome, setTrocarNome] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [processando, setProcessando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const salvandoRef = useRef(false)
  const alertasRef = useRef<HTMLDivElement>(null)
  const responsavelRef = useRef<HTMLDivElement>(null)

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
  // Os prints ficam no fechamento; os relatórios antigos têm os deles.
  const printsDia = usePrintsDoFechamento(fDia)
  const printsDoDia = listaDePrints(printsDia.prints)
  const antigos = printsAntigos({ imagem1, imagem2 })
  const totalPrints = printsDoDia.length + antigos.length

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
      levarParaOutroDia(localNavegador, DOC_RELATORIO, chaveRelatorioDoDia(dia, turno), dia, c)
      await sinc.descartar()
    }
    navigate(`/relatorios/novo?data=${dia}${parametroTurno(turno)}`, { replace: true })
  }

  /** Confere e grava o relatório. null = não gravou (o motivo já está na tela). */
  async function gravar() {
    if (salvandoRef.current) return null
    setErro(null)
    setInfo(null)
    if (!dataValida(data)) {
      setErro('Informe uma data válida.')
      mostrarAlertas()
      return null
    }
    // Relatório novo precisa do nome (os antigos, já salvos sem nome, continuam podendo ser corrigidos).
    if (!jaSalvo && !quemFez.trim()) {
      setFaltaNome(true)
      requestAnimationFrame(() => responsavelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      return null
    }
    if (sangriaSemMotivo(sangrias)) {
      setErro('Toda sangria (compra, pagamento ou PIX) com valor precisa ter um motivo escrito.')
      mostrarAlertas()
      return null
    }
    if (outroId) {
      setErro(`Já existe um relatório ${DO_TURNO[turno]} de ${formatarDataBr(data)}. Troque a data ou abra o relatório desse dia.`)
      mostrarAlertas()
      return null
    }
    salvandoRef.current = true
    setSalvando(true)
    try {
      // Junta com o que o outro aparelho fez e grava só se ninguém gravou no meio.
      const r = await sinc.salvar((x) => comValoresDoFechamento(x, fDia))
      return { id: r.registro.id, aviso: textoJuntou(r.juntou, r.conflitos) }
    } catch (e) {
      setErro(mensagemErro(e, 'Erro ao salvar o relatório.'))
      mostrarAlertas()
      return null
    } finally {
      salvandoRef.current = false
      setSalvando(false)
    }
  }

  async function salvar() {
    const r = await gravar()
    if (!r) return
    if (!editando) {
      navigate(`/relatorios/${r.id}`, { replace: true, state: { salvo: true, aviso: r.aviso } })
      return
    }
    setInfo(`Relatório salvo.${r.aviso ? ` ${r.aviso}` : ''}`)
    mostrarAlertas()
  }

  /** Fechamento(s) do mesmo dia e turno deste relatório (vão juntos no PDF). */
  async function buscarFechamentosDoDia(dia: string): Promise<Fechamento[]> {
    return (await listarFechamentos({ dataInicio: dia, dataFim: dia })).filter((f) => f.turno === turno)
  }

  /** Relatório do jeito que está agora (já com o que chegou do outro aparelho), para PDF e impressão. */
  async function relatorioAtual() {
    const atual = comValoresDoFechamento(await sinc.conteudoAtualizado(), fDia)
    return { atual, relatorio: relatorioDoConteudo(atual, turno, idRegistro ? { id: idRegistro, versao: '' } : null) }
  }

  /** Prints do fechamento na hora do PDF (busca de novo: podem ter sido trocados agora há pouco). */
  async function printsParaPdf(f: Fechamento | undefined): Promise<PrintSalvo[]> {
    if (!f) return []
    try {
      return listaDePrints(await buscarPrintsDoFechamento(f.id))
    } catch {
      if (f.id === fDia?.id && printsDia.prints) return printsDoDia
      throw new ErroAmigavel('Não consegui buscar os prints do fechamento. Confira a internet e toque em PDF WhatsApp de novo.')
    }
  }

  async function imprimir() {
    setErro(null)
    setProcessando(true)
    try {
      const { atual, relatorio } = await relatorioAtual()
      const [doDia, pdf, vales] = await Promise.all([buscarFechamentosDoDia(atual.data), carregarPdf(), form.valesParaPdf(atual.data)])
      const fechamentos = comMarmitasDoRelatorio(doDia, [atual])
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
      // O que vai para o WhatsApp tem que estar no sistema: salva antes, se ainda não salvou.
      if (!jaSalvo || sinc.estado.pendente) {
        const r = await gravar()
        if (!r) return
        setInfo(`Relatório salvo.${r.aviso ? ` ${r.aviso}` : ''}`)
      }
      const { atual, relatorio } = await relatorioAtual()
      // Foto tirada no outro aparelho que ainda está chegando: não gera o PDF sem ela.
      if ([atual.imagem1, atual.imagem2].some((v) => v && ehReferenciaFoto(v))) {
        setErro('Uma foto que veio do outro aparelho ainda está chegando. Espere uns segundos (até ela aparecer em Prints) e toque em PDF WhatsApp de novo.')
        mostrarAlertas()
        return
      }
      const [doDia, pdf] = await Promise.all([buscarFechamentosDoDia(atual.data), carregarPdf()])
      const fechamentos = comMarmitasDoRelatorio(doDia, [atual])
      const [vales, prints] = await Promise.all([form.valesParaPdf(atual.data), printsParaPdf(fechamentos[0])])
      const resultado = await pdf.gerarPdfWhatsApp({
        relatorio,
        fechamentos,
        vales,
        imagens: [...prints, ...printsAntigos(atual)],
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
  const estadoNavegacao = location.state as { salvo?: boolean; aviso?: string; fechamento?: string } | null
  useEsquecerAvisoDaNavegacao(Boolean(estadoNavegacao?.salvo || estadoNavegacao?.fechamento))

  const descartarAlteracoes = useCallback(async () => {
    await sinc.descartar()
    window.location.reload()
  }, [sinc])

  if (!pronto) {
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

  // A noite de hoje, para quem está no caixa, é sempre na tela da noite (com o fechamento e o envio juntos).
  if (editando && papel === 'noite' && registro?.data === hojeDaLoja()) return <Navigate to={linkDaNoite('relatorio', registro.data)} replace />

  // Veio de outra tela: relatório recém-criado ou alterações do fechamento feitas a partir daqui.
  const avisoDaNavegacao = estadoNavegacao?.salvo
    ? `Relatório salvo.${estadoNavegacao.aviso ? ` ${estadoNavegacao.aviso}` : ''}`
    : estadoNavegacao?.fechamento
  const tudoSalvo = jaSalvo && !sinc.estado.pendente
  const linkPrints = fDia ? `/fechamento/${fDia.id}/editar` : ''
  // Editar o fechamento a partir daqui volta para cá.
  const estadoVoltar = { voltarPara: `${location.pathname}${location.search}` }
  const semana = diaDaSemana(data)
  const resumoPrints =
    totalPrints > 0
      ? `${totalPrints} print${totalPrints > 1 ? 's' : ''}`
      : !fechamentoAtual || (fDia && !printsDia.prints && !printsDia.erro)
        ? 'Buscando...'
        : 'Nenhum print'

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

      {avisoDaNavegacao && !info && (
        <div role="status" className="flex items-start gap-2 rounded-xl bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-900/70 px-4 py-3 text-sm text-green-800 dark:text-green-300">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> {avisoDaNavegacao}
        </div>
      )}

      <AvisosSincronia estado={sinc.estado} nome="relatório" onDescartar={descartarAlteracoes} />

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
              onChange={(e) => (editando ? mudar({ data: e.target.value }) : void trocarDia(e.target.value))}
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
          {fDia?.responsavel && quemFez === fDia.responsavel && !trocarNome ? (
            // Quase sempre é a mesma pessoa que fechou o caixa: não pergunta de novo.
            <p className="text-sm text-gray-700 dark:text-gray-200">
              Feito por <strong>{quemFez}</strong>, que fechou o caixa.{' '}
              <button type="button" onClick={() => setTrocarNome(true)} className="font-semibold underline">
                Foi outra pessoa
              </button>
            </p>
          ) : (
            <EscolhaResponsavel
              titulo="Quem está fazendo o relatório?"
              value={quemFez}
              onChange={(nome) => {
                mudar({ responsavel: nome })
                setNomeMexido(true)
                setTrocarNome(true)
                setFaltaNome(false)
              }}
              erro={faltaNome ? 'Toque no nome de quem está fazendo o relatório e salve de novo.' : null}
            />
          )}
        </div>
        <DadosDoFechamento
          titulo={`Do fechamento ${DO_TURNO[turno]}`}
          valores={
            fDia && {
              abertura: fDia.lc.dinheiroAbertura,
              suprimento: fDia.suprimento,
              suprimentoObs: fDia.suprimentoObs,
              fechamento: fDia.lc.dinheiroFechamento,
            }
          }
        >
          {!fechamentoAtual ? (
            <p className="text-sm text-gray-400 dark:text-gray-500">Buscando o fechamento do dia...</p>
          ) : fDia ? (
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Vem do fechamento do caixa deste dia, sem precisar digitar de novo. Para mudar,{' '}
              <Link to={`/fechamento/${fDia.id}`} className="font-semibold underline">
                abra o fechamento
              </Link>
              .
            </p>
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
        </DadosDoFechamento>
      </section>

      <CamposRelatorio
        c={c}
        mudar={mudar}
        turno={turno}
        funcionarios={form.funcionarios}
        consumoTravado={form.consumoTravado}
        vales={form.vales}
        erroVales={form.erroVales}
        onValesMudou={form.onValesMudou}
        marmitasNoFechamento={marmitasNoFechamento}
        produtos={produtos}
        prints={
          <Secao
            titulo="Prints (PDF WhatsApp)"
            icone={ImageIcon}
            resumo={resumoPrints}
            ajuda="Os prints são colocados no fechamento do caixa e aparecem aqui sozinhos. Entram como páginas extras só no PDF para WhatsApp."
          >
            {totalPrints > 0 && (
              <MiniaturasPrints
                prints={[...printsDoDia, ...antigos]}
                podeRemover={(nome) => antigos.some((p) => p.nome === nome)}
                onRemover={(nome) => (nome === NOMES_ANTIGOS.imagem1 ? mudar({ imagem1: null }) : mudar({ imagem2: null }))}
              />
            )}
            {printsDia.erro && <p className="text-sm text-amber-700 dark:text-amber-400">Não consegui carregar os prints agora (sem internet?).</p>}
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {fDia ? 'Para colocar ou trocar um print, ' : `Ainda não há fechamento ${DO_TURNO[turno]} neste dia. Os prints são colocados lá: `}
              <Link
                to={fDia ? linkPrints : `/novo?data=${data}${parametroTurno(turno)}`}
                state={fDia ? estadoVoltar : undefined}
                className="font-semibold underline"
              >
                {fDia ? 'edite o fechamento' : `fazer o fechamento ${DO_TURNO[turno]}`}
              </Link>
              .
            </p>
          </Secao>
        }
      />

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
            descricao={`Excluir o relatório de ${formatarDataBr(data)}?${antigos.length > 0 ? ' Os prints que estão nele também são apagados.' : ''}`}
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
        <div className="max-w-2xl mx-auto px-1 pb-1.5 min-h-[1rem] space-y-1.5">
          <AvisoConflitos sincs={[sinc]} />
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
            className={`flex-1 rounded-xl py-3 text-sm font-semibold disabled:opacity-50 ${noite && tudoSalvo ? COR_PRINCIPAL : COR_SECUNDARIA}`}
          >
            {processando ? 'Gerando...' : 'PDF WhatsApp'}
          </button>
          <button
            type="button"
            disabled={salvando}
            onClick={salvar}
            className={`flex-1 rounded-xl py-3 text-sm font-semibold disabled:opacity-50 ${noite && tudoSalvo ? COR_SECUNDARIA : COR_PRINCIPAL}`}
          >
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>
    </div>
  )
}
