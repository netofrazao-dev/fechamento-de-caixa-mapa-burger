import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Image as ImageIcon, Printer } from 'lucide-react'
import CamposRelatorio from '../components/CamposRelatorio'
import DadosDoFechamento from '../components/DadosDoFechamento'
import EscolhaResponsavel from '../components/EscolhaResponsavel'
import { CampoDia, RodapeFormulario } from '../components/FormularioAvulso'
import MensagemEscrita, { AvisoCopia, BotaoCopiar } from '../components/MensagemEscrita'
import MiniaturasPrints from '../components/MiniaturasPrints'
import Secao from '../components/Secao'
import { BotaoExcluir, CaixaErro } from '../components/Avisos'
import { AvisosSincronia } from '../components/StatusSincronia'
import { Aviso, CabecalhoPagina, Carregando, Pagina } from '../components/ui'
import { useAuth } from '../lib/auth'
import { comMarmitasDoRelatorio, formatarMoeda, totalMarmitas } from '../lib/calculations'
import { formatarDataBr } from '../lib/datas'
import { chaveRelatorioDoDia, DOC_RELATORIO } from '../lib/documentos'
import { ErroAmigavel, mensagemErro, mensagemErroDepoisDeCopiar } from '../lib/erros'
import { buscarPrintsDoFechamento, listarFechamentos } from '../lib/fechamentoService'
import { mensagemDoDia } from '../lib/mensagemWhatsApp'
import { ehReferenciaFoto, textoJuntou } from '../lib/mesclagem'
import { ROTAS } from '../lib/navegacao'
import { comValoresDoFechamento, linkDaNoite, relatorioDoConteudo } from '../lib/noite'
import { carregarPdf, DICA_PAPEL_80MM } from '../lib/pdfSobDemanda'
import { listaDePrints, NOMES_ANTIGOS, printsAntigos, type PrintSalvo } from '../lib/prints'
import { buscarIdRelatorioPorData, excluirRelatorio } from '../lib/relatorioService'
import { sangriaSemMotivo } from '../lib/resumosRelatorio'
import { levarParaOutroDia } from '../lib/sincronia'
import { localNavegador } from '../lib/sincroniaSupabase'
import { plural } from '../lib/texto'
import { diaDoTurno, DO_TURNO, hojeDaLoja, parametroTurno, turnoDoFormulario } from '../lib/turno'
import { useAtualizarAoVoltar, useEsquecerAvisoDaNavegacao } from '../lib/useAtualizarAoVoltar'
import { useCopia } from '../lib/useCopia'
import { useFormRelatorio } from '../lib/useFormRelatorio'
import { usePrintsDoFechamento } from '../lib/usePrintsDoFechamento'
import { useProdutosEstoque } from '../lib/useProdutosEstoque'
import { dataValida } from '../lib/vales'
import type { Fechamento } from '../types/fechamento'

const AOS_RELATORIOS = { para: ROTAS.relatorios, texto: 'Voltar aos relatórios' }
const BOTAO = 'flex min-h-12 items-center justify-center gap-2 text-sm'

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
  /** `salvo`: diz que está salvo, então some assim que alguma coisa mudar. */
  const [info, setInfo] = useState<{ texto: string; salvo: boolean } | null>(null)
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

  // O botão laranja é sempre o próximo passo: Salvar e, com tudo salvo, PDF WhatsApp.
  const tudoSalvo = jaSalvo && !sinc.estado.pendente

  /** O relatório escrito, para colar no WhatsApp (null = sem o fechamento ou os vales do dia, que vão nele). */
  const mensagem =
    fechamentoAtual && !fechamentoAtual.erro && form.vales && !form.erroVales
      ? mensagemDoDia({
          relatorio: relatorioDoConteudo(comValoresDoFechamento(c, fDia), turno, null),
          fechamentos: comMarmitasDoRelatorio(fDia ? [fDia] : [], [c]),
          vales: form.vales,
          produtosEstoque: data < hojeDaLoja() ? null : produtos.nomes,
        })
      : null
  const copia = useCopia(mensagem)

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

  /** false = falta arrumar alguma coisa antes de gravar (o motivo já está na tela). */
  function podeGravar() {
    // Relatório novo precisa do nome (os antigos, já salvos sem nome, continuam podendo ser corrigidos).
    if (dataValida(data) && !jaSalvo && !quemFez.trim()) {
      setFaltaNome(true)
      requestAnimationFrame(() => responsavelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      return false
    }
    const motivo = !dataValida(data)
      ? 'Informe uma data válida.'
      : sangriaSemMotivo(sangrias)
        ? 'Toda sangria (compra, pagamento ou PIX) com valor precisa ter um motivo escrito.'
        : outroId
          ? `Já existe um relatório ${DO_TURNO[turno]} de ${formatarDataBr(data)}. Troque a data ou abra o relatório desse dia.`
          : null
    if (!motivo) return true
    setErro(motivo)
    mostrarAlertas()
    return false
  }

  /** Confere e grava o relatório. null = não gravou (o motivo já está na tela). */
  async function gravar(jaCopiou = false) {
    if (salvandoRef.current) return null
    setErro(null)
    setInfo(null)
    if (!podeGravar()) return null
    salvandoRef.current = true
    setSalvando(true)
    try {
      // Junta com o que o outro aparelho fez e grava só se ninguém gravou no meio.
      const r = await sinc.salvar((x) => comValoresDoFechamento(x, fDia))
      return { id: r.registro.id, aviso: textoJuntou(r.juntou, r.conflitos) }
    } catch (e) {
      setErro((jaCopiou ? mensagemErroDepoisDeCopiar : mensagemErro)(e, 'Não consegui salvar o relatório.'))
      mostrarAlertas()
      return null
    } finally {
      salvandoRef.current = false
      setSalvando(false)
    }
  }

  async function salvar() {
    copia.limparAviso()
    const r = await gravar()
    if (!r) return
    if (!editando) {
      navigate(`/relatorios/${r.id}`, { replace: true, state: { salvo: true, aviso: r.aviso } })
      return
    }
    setInfo({ texto: `Relatório salvo.${r.aviso ? ` ${r.aviso}` : ''}`, salvo: true })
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

  async function copiarMensagem() {
    if (salvandoRef.current) return
    copia.limparAviso()
    setErro(null)
    setInfo(null)
    if (!tudoSalvo && !podeGravar()) return
    // Confere o fechamento e os vales: se mudaram agora há pouco, a tela avisa que a mensagem mudou.
    setVersaoDia((v) => v + 1)
    form.onValesMudou({})
    if (!mensagem) {
      setErro('Não consegui buscar o fechamento e os vales do dia, e eles vão na mensagem. Confira a internet e toque de novo em Copiar mensagem.')
      mostrarAlertas()
      return
    }
    // Antes de salvar: o iPhone só deixa copiar logo depois do toque.
    const copiou = await copia.copiar(mensagem)
    if (tudoSalvo) return
    const r = await gravar(copiou)
    if (r) setInfo({ texto: `Relatório salvo.${r.aviso ? ` ${r.aviso}` : ''}`, salvo: true })
  }

  async function imprimir() {
    copia.limparAviso()
    setErro(null)
    setProcessando(true)
    try {
      const { atual, relatorio } = await relatorioAtual()
      const [doDia, pdf, vales] = await Promise.all([buscarFechamentosDoDia(atual.data), carregarPdf(), form.valesParaPdf(atual.data)])
      const fechamentos = comMarmitasDoRelatorio(doDia, [atual])
      pdf.imprimirDiaCompleto({ relatorio, fechamentos, vales })
      // Com papel "Carta"/A4 a impressora térmica solta uma folha inteira de papel em branco.
      setInfo({ texto: DICA_PAPEL_80MM, salvo: false })
    } catch (e) {
      setErro(mensagemErro(e, 'Não consegui gerar a impressão.'))
      mostrarAlertas()
    } finally {
      setProcessando(false)
    }
  }

  async function baixarPdfWhatsApp() {
    copia.limparAviso()
    setErro(null)
    setProcessando(true)
    try {
      // O que vai para o WhatsApp tem que estar no sistema: salva antes, se ainda não salvou.
      if (!jaSalvo || sinc.estado.pendente) {
        const r = await gravar()
        if (!r) return
        setInfo({ texto: `Relatório salvo.${r.aviso ? ` ${r.aviso}` : ''}`, salvo: true })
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
      if (resultado === 'baixado') setInfo({ texto: 'PDF baixado. Agora é só anexar no WhatsApp.', salvo: true })
    } catch (e) {
      setErro(mensagemErro(e, 'Não consegui gerar o PDF.'))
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

  const titulo = editando || jaSalvo ? `Relatório ${DO_TURNO[turno]} de ${formatarDataBr(data)}` : `Novo relatório ${DO_TURNO[turno]}`
  if (!pronto || erroCarregar) {
    return (
      <Pagina>
        <CabecalhoPagina titulo={erroCarregar ? 'Relatório' : titulo} voltar={AOS_RELATORIOS} />
        {erroCarregar ? <CaixaErro>{erroCarregar}</CaixaErro> : <Carregando linhas={5} />}
      </Pagina>
    )
  }

  // A noite de hoje, para quem está no caixa, é sempre na tela da noite (com o fechamento e o envio juntos).
  if (editando && papel === 'noite' && registro?.data === hojeDaLoja()) return <Navigate to={linkDaNoite('relatorio', registro.data)} replace />

  // Veio de outra tela: relatório recém-criado ou alterações do fechamento feitas a partir daqui.
  const avisoDaNavegacao = estadoNavegacao?.salvo
    ? tudoSalvo && `Relatório salvo.${estadoNavegacao.aviso ? ` ${estadoNavegacao.aviso}` : ''}`
    : estadoNavegacao?.fechamento
  // Editar o fechamento a partir daqui volta para cá.
  const estadoVoltar = { voltarPara: `${location.pathname}${location.search}` }
  const fazerFechamento = `/novo?data=${data}${parametroTurno(turno)}`
  const buscandoPrints = !fechamentoAtual || (fDia && !printsDia.prints && !printsDia.erro)
  const resumoPrints = totalPrints > 0 ? plural(totalPrints, 'print') : buscandoPrints ? 'Buscando...' : 'Nenhum print'

  return (
    <Pagina rodape="alto">
      <CabecalhoPagina titulo={titulo} subtitulo="Preencha só o que aconteceu. O que ficar vazio não sai no PDF." voltar={AOS_RELATORIOS} />

      {avisoDaNavegacao && !info && <Aviso tom="sucesso">{avisoDaNavegacao}</Aviso>}

      <AvisosSincronia estado={sinc.estado} nome="relatório" onDescartar={descartarAlteracoes} />

      <section aria-label="Dia e responsável" className="cartao space-y-3 p-4">
        <CampoDia rotulo="Data" turno={turno} data={data} onChange={(dia) => (editando ? mudar({ data: dia }) : void trocarDia(dia))} />
        {!editando && jaSalvo && idRegistro && (
          <Aviso tom="info">
            Este dia já tem relatório {DO_TURNO[turno]} salvo (antes ou no outro aparelho): você está continuando ele. O que mudar aqui é juntado quando salvar.
          </Aviso>
        )}
        {outroId && (
          <Aviso tom="atencao">
            Já existe um relatório {DO_TURNO[turno]} de {formatarDataBr(data)}.{' '}
            <Link to={`/relatorios/${outroId}`} className="font-semibold underline">
              Abrir o relatório
            </Link>{' '}
            ou troque a data acima.
          </Aviso>
        )}
        <div ref={responsavelRef} className="scroll-mt-24">
          {fDia?.responsavel && quemFez === fDia.responsavel && !trocarNome ? (
            // Quase sempre é a mesma pessoa que fechou o caixa: não pergunta de novo.
            <p className="text-sm text-gray-700 dark:text-gray-200">
              Feito por <strong>{quemFez}</strong>, que fechou o caixa.{' '}
              <button type="button" onClick={() => setTrocarNome(true)} className="font-semibold underline underline-offset-2">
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
              aberto={trocarNome}
            />
          )}
        </div>
        <DadosDoFechamento
          titulo={`Vem do fechamento ${DO_TURNO[turno]}, sem digitar de novo`}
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
            <p className="text-sm text-gray-600 dark:text-gray-300">Buscando o fechamento do dia...</p>
          ) : fDia ? (
            <p className="text-xs text-gray-600 dark:text-gray-300">
              Para mudar,{' '}
              <Link to={`/fechamento/${fDia.id}`} className="font-semibold underline underline-offset-2">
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
                <Link to={fazerFechamento} className="inline-block text-sm font-semibold text-gray-900 underline underline-offset-2 dark:text-gray-100">
                  Fazer o fechamento {DO_TURNO[turno]}
                </Link>
              )}
              {/* Relatórios antigos tinham esses valores digitados aqui (antes de virem do fechamento). */}
              {(aberturaCaixa > 0 || fechamentoCaixa > 0 || (quantidadeVendida > 0 && marmitas.length === 0)) && (
                <p className="text-xs text-gray-600 dark:text-gray-300">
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
          <Secao titulo="Prints" icone={ImageIcon} resumo={resumoPrints} ajuda="São colocados no fechamento do caixa e vão junto no PDF do WhatsApp.">
            {totalPrints > 0 && (
              <MiniaturasPrints
                prints={[...printsDoDia, ...antigos]}
                podeRemover={(nome) => antigos.some((p) => p.nome === nome)}
                onRemover={(nome) => (nome === NOMES_ANTIGOS.imagem1 ? mudar({ imagem1: null }) : mudar({ imagem2: null }))}
              />
            )}
            {printsDia.erro && <Aviso tom="atencao">Não consegui carregar os prints agora (sem internet?).</Aviso>}
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {fDia ? 'Para colocar ou trocar um print, ' : `Ainda não há fechamento ${DO_TURNO[turno]} neste dia. Os prints são colocados lá: `}
              <Link to={fDia ? `/fechamento/${fDia.id}/editar` : fazerFechamento} state={fDia ? estadoVoltar : undefined} className="font-semibold underline underline-offset-2">
                {fDia ? 'edite o fechamento' : `fazer o fechamento ${DO_TURNO[turno]}`}
              </Link>
              .
            </p>
          </Secao>
        }
      />

      {mensagem && <MensagemEscrita texto={mensagem} copia={copia.situacao} />}

      <div ref={alertasRef} className="scroll-mb-44 space-y-3 empty:hidden">
        {info && (tudoSalvo || !info.salvo) && <Aviso tom="sucesso">{info.texto}</Aviso>}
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
        <div className="flex pt-2">
          <BotaoExcluir
            rotulo="Excluir relatório"
            descricao={`Excluir o relatório de ${formatarDataBr(data)}?${antigos.length > 0 ? ' Os prints que estão nele também são apagados.' : ''}`}
            onExcluir={async () => {
              try {
                await excluirRelatorio(idRegistro)
              } catch (e) {
                throw new Error(mensagemErro(e, 'Não consegui excluir.'))
              }
              sinc.esquecer()
              navigate(ROTAS.relatorios, { replace: true })
            }}
          />
        </div>
      )}

      <RodapeFormulario sinc={sinc}>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <button type="button" onClick={imprimir} disabled={processando} title="PDF para impressora térmica (80mm)" className={`botao-secundario ${BOTAO}`}>
            <Printer size={17} aria-hidden />
            Impressão
          </button>
          <BotaoCopiar
            copia={copia.situacao}
            disabled={salvando || !fechamentoAtual || !form.vales || !produtos.nomes}
            onClick={() => void copiarMensagem()}
            className={BOTAO}
          />
          <button
            type="button"
            onClick={baixarPdfWhatsApp}
            disabled={processando}
            title="PDF completo para enviar no WhatsApp"
            className={`${noite && tudoSalvo ? 'botao-primario' : 'botao-secundario'} ${BOTAO}`}
          >
            {processando ? 'Gerando...' : 'PDF WhatsApp'}
          </button>
          <button type="button" disabled={salvando} onClick={salvar} className={`${noite && tudoSalvo ? 'botao-secundario' : 'botao-primario'} ${BOTAO}`}>
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
        <AvisoCopia copia={copia.situacao} salvando={salvando} />
      </RodapeFormulario>
    </Pagina>
  )
}
