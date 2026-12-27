import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { History } from 'lucide-react'
import AbasNoite from '../components/AbasNoite'
import BlocoLugar from '../components/BlocoLugar'
import CamposFechamento from '../components/CamposFechamento'
import CamposRelatorio from '../components/CamposRelatorio'
import ContagemEstoque from '../components/ContagemEstoque'
import DadosDoFechamento from '../components/DadosDoFechamento'
import EnviarNoite, { type AcaoNoite } from '../components/EnviarNoite'
import EscolhaResponsavel from '../components/EscolhaResponsavel'
import NotaMadrugada from '../components/NotaMadrugada'
import RodapeNoite from '../components/RodapeNoite'
import { AvisosSincronia } from '../components/StatusSincronia'
import { Carregando, Pagina } from '../components/ui'
import { baixarArquivo, compartilharArquivo, tituloDoArquivo } from '../lib/arquivos'
import { useAuth } from '../lib/auth'
import { comMarmitasDoRelatorio, formatarMoeda } from '../lib/calculations'
import { diaDaSemana, formatarDataBr } from '../lib/datas'
import { DestinoContext, idDoLugar, type Lugar } from '../lib/destino'
import { chaveFechamentoDoDia, chaveRelatorioDoDia, DOC_FECHAMENTO, DOC_RELATORIO } from '../lib/documentos'
import { formatarHoraRascunho } from '../lib/draft'
import { assinaturaVales, situacaoDoEnvio, type SituacaoEnvio } from '../lib/envioNoite'
import { ErroAmigavel, mensagemErro, mensagemErroDepoisDeCopiar } from '../lib/erros'
import { buscarIdFechamento } from '../lib/fechamentoService'
import { montarLinhasEstoque } from '../lib/estoque'
import { enterVaiParaOProximo } from '../lib/foco'
import { mensagemDoDia } from '../lib/mensagemWhatsApp'
import { ehReferenciaFoto, textoJuntou, type ConteudoFechamento, type ConteudoRelatorio } from '../lib/mesclagem'
import {
  abaDaRota,
  comValoresDoFechamento,
  faltaTotalSistema,
  fechamentoDoConteudo,
  pendenciasDaNoite,
  relatorioDoConteudo,
  relatorioVazio,
  ROTA_ESTOQUE,
  ROTAS_NOITE,
  semFechamento,
  situacaoDaParte,
  valoresDesatualizados,
  type AbaNoite,
} from '../lib/noite'
import { carregarPdf, DICA_PAPEL_80MM } from '../lib/pdfSobDemanda'
import { listaDePrints, printsAntigos } from '../lib/prints'
import { buscarIdRelatorioPorData } from '../lib/relatorioService'
import { levarParaOutroDia } from '../lib/sincronia'
import { localNavegador } from '../lib/sincroniaSupabase'
import { diaDoTurno, hojeDaLoja } from '../lib/turno'
import { useAtualizarAoVoltar } from '../lib/useAtualizarAoVoltar'
import { useCopia } from '../lib/useCopia'
import { useEnvioNoite } from '../lib/useEnvioNoite'
import { useFormFechamento, type FormFechamento } from '../lib/useFormFechamento'
import { useFormRelatorio, type FormRelatorio } from '../lib/useFormRelatorio'
import { useLargo } from '../lib/useLargo'
import { useOnline } from '../lib/useOnline'
import { useProdutosEstoque } from '../lib/useProdutosEstoque'
import { useToque } from '../lib/useToque'
import { dataValida } from '../lib/vales'

const TURNO = 'noite'

/** Computador: cada parte rola sozinha, e as duas ficam sempre à vista. */
const COLUNA = 'space-y-3 lg:overflow-y-auto lg:px-2 lg:pt-1 lg:pb-6 lg:[scrollbar-gutter:stable] lg:[scrollbar-width:thin]'

/**
 * A noite inteira numa tela só, em três abas: Fechamento, Relatório e Enviar. Quem fecha o caixa
 * preenche os dois ao mesmo tempo, indo e voltando; no fim confere, salva e envia tudo de uma vez.
 * No computador, onde cabe, o fechamento e o relatório ficam lado a lado.
 */
export default function Noite() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  // A contagem do estoque abre por cima: por baixo continua a aba em que a pessoa estava.
  const contando = pathname === ROTA_ESTOQUE
  const [abaPorBaixo, setAbaPorBaixo] = useState<AbaNoite>('relatorio')
  const aba = contando ? abaPorBaixo : abaDaRota(pathname)
  if (aba !== abaPorBaixo) setAbaPorBaixo(aba)
  // Muda sozinho quando o dia vira, mas só se não há nada sem salvar na tela (senão ela esvaziaria).
  const [diaPadrao, setDiaPadrao] = useState(() => diaDoTurno(TURNO))
  const doLink = params.get('data')
  const dia = doLink && dataValida(doLink) ? doLink : diaPadrao
  const semSalvar = useRef(true)
  const marcarSemSalvar = useCallback((sim: boolean) => {
    semSalvar.current = sim
  }, [])
  useAtualizarAoVoltar(() => {
    const agora = diaDoTurno(TURNO)
    if (agora === diaPadrao || semSalvar.current) return
    setDiaPadrao(agora)
    // Estava na noite que acabou: a nova começa pelo fechamento. (Um dia aberto de propósito continua aberto.)
    if (dia === diaPadrao) navigate(ROTAS_NOITE.fechamento, { replace: true })
  }, 15_000)
  return <NoiteDoDia key={dia} dia={dia} aba={aba} contando={contando} onSemSalvar={marcarSemSalvar} />
}

function NoiteDoDia({ dia, aba, contando, onSemSalvar }: { dia: string; aba: AbaNoite; contando: boolean; onSemSalvar: (sim: boolean) => void }) {
  const f = useFormFechamento({ dia, turno: TURNO })
  const r = useFormRelatorio({ dia, turno: TURNO })
  // Começou a preencher um vale e ainda não tocou em "Lançar vale".
  const [valePelaMetade, setValePelaMetade] = useState(false)
  const pronto = f.pronto && r.pronto
  const semSalvar = !pronto || f.pendente || r.pendente || valePelaMetade
  useEffect(() => onSemSalvar(semSalvar), [onSemSalvar, semSalvar])
  if (!pronto) {
    return (
      <Pagina>
        <Carregando linhas={4} />
      </Pagina>
    )
  }
  return <NoiteAberta dia={dia} aba={aba} contando={contando} f={f} r={r} valePelaMetade={valePelaMetade} setValePelaMetade={setValePelaMetade} />
}

/** A primeira conferência com a nuvem ainda não voltou (sem internet, não fica esperando). */
const esperandoNuvem = ({ sinc: { estado } }: FormFechamento | FormRelatorio) => estado.online && estado.sincronizadoEm === null

/** O que está salvo de uma das partes, com o conteúdo completo (vai para o PDF). */
interface ParteSalva<C> {
  conteudo: C
  banco: { id: string; versao: string }
}

interface NoiteSalva {
  /** null = o fechamento está vazio (só o relatório é salvo). */
  caixa: ParteSalva<ConteudoFechamento> | null
  /** null = "Só salvar" com o relatório ainda vazio. */
  relatorio: ParteSalva<ConteudoRelatorio> | null
  /** "Fechamento salvo.", "Fechamento e relatório salvos."... */
  texto: string
}

/** PDF já gerado, esperando o toque que abre o WhatsApp. */
interface PdfPronto {
  blob: Blob
  nome: string
  fechamento: string | null
  relatorio: string | null
  vales: string
}

interface PropsAberta {
  dia: string
  aba: AbaNoite
  /** A contagem do estoque está aberta, por cima da noite. */
  contando: boolean
  f: FormFechamento
  r: FormRelatorio
  valePelaMetade: boolean
  setValePelaMetade: (sim: boolean) => void
}

function NoiteAberta({ dia, aba, contando, f, r, valePelaMetade, setValePelaMetade }: PropsAberta) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { papel } = useAuth()
  const toque = useToque()
  const ladoALado = useLargo() && aba !== 'enviar'
  const internet = useOnline()
  const produtos = useProdutosEstoque()
  const { envio, conferido: envioConferido, registrar } = useEnvioNoite(dia, 30_000)

  const [etapa, setEtapa] = useState<'salvando' | 'gerando' | null>(null)
  const ocupadoRef = useRef(false)
  const [erro, setErro] = useState<string | null>(null)
  /** `salvo`: diz que está salvo, então some assim que alguma coisa mudar. */
  const [aviso, setAviso] = useState<{ texto: string; salvo: boolean } | null>(null)
  const [perguntando, setPerguntando] = useState<AcaoNoite | null>(null)
  /** Avisos que a pessoa já disse que estão certos (não pergunta de novo enquanto o texto for o mesmo). */
  const [aceitos, setAceitos] = useState<string[]>([])
  const [pdfPronto, setPdfPronto] = useState<PdfPronto | null>(null)

  // ─── Situação ───────────────────────────────────────────────
  const semCaixa = semFechamento({ fechamento: f.c, fechamentoSalvo: f.jaSalvo })
  const vales = r.vales ?? []
  const semRelatorio = !r.jaSalvo && relatorioVazio(r.c, vales.length)
  const situacaoFechamento = situacaoDaParte({ salvo: f.jaSalvo, pendente: f.pendente, vazio: semCaixa, buscando: esperandoNuvem(f) })
  const situacaoRelatorio = situacaoDaParte({ salvo: r.jaSalvo, pendente: r.pendente, vazio: semRelatorio, buscando: esperandoNuvem(r) })
  const vazia = semCaixa && semRelatorio && !valePelaMetade
  /** Abriu agora e ainda não sabe se a noite já tem alguma coisa (preenchida ou salva em outro aparelho). */
  const buscando = vazia && (situacaoFechamento === 'buscando' || situacaoRelatorio === 'buscando')
  // A parte que ainda está vazia não conta como "falta salvar".
  const faltaSalvar = (!semCaixa && situacaoFechamento !== 'salvo') || (!semRelatorio && situacaoRelatorio !== 'salvo')
  const tudoSalvo = !faltaSalvar && (f.jaSalvo || r.jaSalvo)
  // (Salvo assim mesmo: mostra o resultado, igual ao histórico e ao PDF.)
  const faltaSistema = faltaTotalSistema(f.c, f.resultado.totalCaixa) && (!f.jaSalvo || f.pendente)
  const hoje = hojeDaLoja()
  const antiga = dia < hoje

  const versoes = {
    fechamento: f.sinc.estado.banco?.versao ?? null,
    relatorio: r.sinc.estado.banco?.versao ?? null,
    vales: r.vales && !r.erroVales ? assinaturaVales(r.vales) : null,
  }
  const pendente = f.pendente || r.pendente
  // Só diz que mudou depois de conferir com a nuvem (ao abrir, o aparelho pode estar atrasado).
  const conferido = f.sinc.estado.sincronizadoEm !== null && r.sinc.estado.sincronizadoEm !== null
  const situacaoEnvio: SituacaoEnvio = envio && !conferido && !pendente ? 'enviado' : situacaoDoEnvio(envio, { ...versoes, pendente })
  const pdfValido =
    pdfPronto &&
    !pendente &&
    pdfPronto.fechamento === versoes.fechamento &&
    pdfPronto.relatorio === versoes.relatorio &&
    (versoes.vales === null || pdfPronto.vales === versoes.vales)
      ? pdfPronto
      : null

  const itens = pendenciasDaNoite({
    fechamento: f.c,
    relatorio: r.c,
    fechamentoSalvo: f.jaSalvo,
    fechamentoPendente: f.pendente,
    relatorioSalvo: r.jaSalvo,
    relatorioPendente: r.pendente,
    qtdVales: vales.length,
    valePelaMetade,
    hoje,
    recentes: f.recentes,
    produtosEstoque: produtos.nomes,
  }).filter((i) => i.tipo === 'falta' || !aceitos.includes(i.texto))
  const itensDe = (acao: AcaoNoite | null) => {
    if (acao === 'salvar') return itens.filter((i) => !i.soNoEnvio)
    // A mensagem escrita não leva os prints.
    return acao === 'copiar' ? itens.filter((i) => i.lugar !== 'prints-enviar') : itens
  }

  // ─── Trocar de aba e pular para um lugar ────────────────────
  const [pulo, setPulo] = useState<{ aba: AbaNoite; lugar: Lugar; vez: number } | null>(null)
  const pulos = useRef(0)
  const abaVista = useRolagemPorAba(aba)

  const irPara = useCallback(
    (destino: AbaNoite, lugar?: Lugar) => {
      if (lugar) setPulo({ aba: destino, lugar, vez: ++pulos.current })
      navigate({ pathname: ROTAS_NOITE[destino], search }, { replace: true })
    },
    [navigate, search],
  )
  useEffect(() => {
    if (!pulo || pulo.aba !== aba) return
    document.getElementById(idDoLugar(pulo.lugar))?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    const t = setTimeout(() => setPulo(null), 2500)
    return () => clearTimeout(t)
  }, [pulo, aba])

  const contarEstoque = useCallback(() => navigate({ pathname: ROTA_ESTOQUE, search }), [navigate, search])
  /** Na lista da aba Enviar: no celular, contar o estoque já abre a contagem. */
  const irOuContar = (destino: AbaNoite, lugar: Lugar) => (lugar === 'estoque' && toque ? contarEstoque() : irPara(destino, lugar))
  /** Volta para onde a pessoa estava, igual ao "voltar" do celular (aberta direto pelo atalho, vai para o relatório). */
  const fecharContagem = () => {
    if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1)
    else irPara('relatorio')
  }

  // O nome de quem está no caixa é pedido na aba em que estiver faltando, e a pergunta fica até sair
  // dela (não some no meio de um nome que está sendo escrito).
  const quemFechou = f.c.responsavel.trim()
  const [faltavaNome, setFaltavaNome] = useState(false)
  const faltaNome = !f.jaSalvo && !quemFechou && !esperandoNuvem(f)
  if (faltaNome && !faltavaNome) setFaltavaNome(true)
  const perguntarNome = !f.jaSalvo && (faltavaNome || !quemFechou)

  /** O relatório escrito, para colar no WhatsApp: os mesmos dados do PDF, com o que está na tela agora. */
  const escreverMensagem = (semSistema = false) =>
    mensagemDoDia({
      relatorio: relatorioDoConteudo(comValoresDoFechamento(r.c, semCaixa ? null : f.c, quemFechou), TURNO, null),
      fechamentos: semCaixa ? [] : [fechamentoDoConteudo(f.c, TURNO, null)],
      vales,
      // Numa noite que já passou não dá mais para contar: sai só o que foi contado.
      produtosEstoque: antiga ? null : produtos.nomes,
      faltaSistema: semSistema,
    })
  const mensagem = aba === 'enviar' && !vazia ? escreverMensagem() : null
  // Copia na hora do toque, sem tempo de buscar nada: antes disso espera chegar tudo o que vai nela.
  const buscandoMensagem = !r.vales || !produtos.nomes || esperandoNuvem(f) || esperandoNuvem(r)
  const copia = useCopia(mensagem)

  // Ao trocar de aba, some a pergunta que estava aberta.
  const [ultimaAba, setUltimaAba] = useState(aba)
  if (ultimaAba !== aba) {
    setUltimaAba(aba)
    setFaltavaNome(faltaNome)
    setPerguntando(null)
    // Só ao sair da aba Enviar: se saiu enquanto salvava, o resultado espera a pessoa voltar.
    if (ultimaAba === 'enviar') {
      setErro(null)
      setAviso(null)
      copia.limparAviso()
    }
  }

  const abaAgora = useRef(aba)
  useEffect(() => {
    abaAgora.current = aba
  }, [aba])
  const parteEnviar = useRef<HTMLDivElement>(null)
  /** Leva até o começo da aba Enviar, onde aparecem a mensagem e a lista (se a pessoa ainda está nela). */
  const mostrarTopo = () =>
    requestAnimationFrame(() => {
      if (abaAgora.current !== 'enviar') return
      abaVista.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      parteEnviar.current?.scrollTo({ top: 0, behavior: 'smooth' }) // no computador quem rola é a parte
    })

  // ─── Quem fechou e quem fez o relatório ─────────────────────
  function trocarQuemFechou(nome: string) {
    // O relatório acompanha, a não ser que tenha sido outra pessoa.
    if (r.c.responsavel && r.c.responsavel === f.c.responsavel) r.mudar({ responsavel: nome })
    f.mudar({ responsavel: nome })
  }

  // ─── Trocar o dia ───────────────────────────────────────────
  async function trocarDia(novo: string) {
    if (!dataValida(novo) || novo > diaDoTurno(TURNO) || novo === dia) return
    let levar = !f.jaSalvo && !r.jaSalvo && pendente
    if (levar) {
      try {
        // Se o outro dia já tem algo salvo, abre ele e deixa o que foi preenchido guardado neste dia.
        const salvos = await Promise.all([buscarIdFechamento(novo, TURNO), buscarIdRelatorioPorData(novo, undefined, TURNO)])
        levar = salvos.every((x) => !x)
      } catch {
        levar = false
      }
    }
    if (levar) {
      if (f.pendente) levarParaOutroDia(localNavegador, DOC_FECHAMENTO, chaveFechamentoDoDia(novo, TURNO), novo, f.c)
      if (r.pendente) levarParaOutroDia(localNavegador, DOC_RELATORIO, chaveRelatorioDoDia(novo, TURNO), novo, r.c)
      await Promise.all([f.sinc.descartar(), r.sinc.descartar()])
    }
    navigate(`${pathname}?data=${novo}`, { replace: true })
  }

  const descartar = useCallback(async () => {
    await Promise.all([f.sinc.descartar(), r.sinc.descartar()])
    window.location.reload()
  }, [f.sinc, r.sinc])

  // ─── Salvar e enviar ────────────────────────────────────────

  /**
   * Salva o que ainda não está salvo: primeiro o fechamento, depois o relatório (que copia valores dele).
   * Sem mandar o PDF, o relatório vazio fica de fora: gravado em branco, pareceria que já foi feito.
   */
  async function salvarTudo(acao: AcaoNoite): Promise<NoiteSalva> {
    const salvos: string[] = []
    const juntou: string[] = []
    const conflitos: string[] = []

    let caixa: ParteSalva<ConteudoFechamento> | null = null
    if (!semCaixa) {
      // Já salvo: só confere se não chegou nada novo do outro aparelho.
      const agora = f.jaSalvo && !f.pendente ? await f.sinc.situacaoAtualizada() : null
      if (agora?.banco && !agora.pendente) caixa = { conteudo: agora.conteudo, banco: agora.banco }
      else {
        const x = await f.sinc.salvar()
        caixa = { conteudo: x.registro.conteudo, banco: x.registro }
        salvos.push('Fechamento')
        juntou.push(...x.juntou)
        conflitos.push(...x.conflitos)
      }
    }

    const doCaixa = caixa?.conteudo ?? null
    let relatorio: ParteSalva<ConteudoRelatorio> | null = null
    const agora = r.jaSalvo && !r.pendente ? await r.sinc.situacaoAtualizada() : null
    if (agora?.banco && !agora.pendente && !valoresDesatualizados(agora.conteudo, doCaixa, quemFechou)) {
      relatorio = { conteudo: agora.conteudo, banco: agora.banco }
    } else if (acao === 'enviar' || !semRelatorio) {
      try {
        const x = await r.sinc.salvar((c) => comValoresDoFechamento(c, doCaixa, quemFechou))
        relatorio = { conteudo: x.registro.conteudo, banco: x.registro }
        salvos.push('Relatório')
        juntou.push(...x.juntou)
        conflitos.push(...x.conflitos)
      } catch (e) {
        if (salvos.length === 0) throw e
        const motivo = mensagemErro(e, 'Não consegui salvar o relatório.').replace('Nada foi salvo — confira', 'Confira')
        throw new ErroAmigavel(`O fechamento foi salvo, mas o relatório ainda não. ${motivo}`)
      }
    }
    const texto = salvos.length === 2 ? 'Fechamento e relatório salvos.' : salvos.length === 1 ? `${salvos[0]} salvo.` : 'Tudo salvo.'
    return { caixa, relatorio, texto: [texto, textoJuntou([...new Set(juntou)], [...new Set(conflitos)])].filter(Boolean).join(' ') }
  }

  /** O PDF da noite, com o que acabou de ser salvo. */
  async function gerarPdf(caixa: ParteSalva<ConteudoFechamento> | null, relatorio: ParteSalva<ConteudoRelatorio>): Promise<PdfPronto> {
    const fotos = [caixa?.conteudo.imagem1, caixa?.conteudo.imagem2, relatorio.conteudo.imagem1, relatorio.conteudo.imagem2]
    if (fotos.some((v) => v && ehReferenciaFoto(v))) {
      throw new ErroAmigavel('Uma foto que veio do outro aparelho ainda está chegando. Espere uns segundos (até ela aparecer em Prints) e toque em Enviar de novo.')
    }
    const [pdf, valesDoDia] = await Promise.all([carregarPdf(), r.valesParaPdf(dia)])
    const rel = relatorioDoConteudo(relatorio.conteudo, TURNO, relatorio.banco)
    const fechamentos = caixa ? comMarmitasDoRelatorio([fechamentoDoConteudo(caixa.conteudo, TURNO, caixa.banco)], [rel]) : []
    const arquivo = await pdf.arquivoPdfWhatsApp({
      relatorio: rel,
      fechamentos,
      vales: valesDoDia,
      imagens: [...listaDePrints(caixa?.conteudo), ...printsAntigos(relatorio.conteudo)],
    })
    return {
      ...arquivo,
      fechamento: caixa?.banco.versao ?? null,
      relatorio: relatorio.banco.versao,
      vales: assinaturaVales(valesDoDia),
    }
  }

  /** Abre a lista de aplicativos do celular (WhatsApp) ou baixa o PDF no computador. */
  async function mandar(pdf: PdfPronto) {
    const como = await compartilharArquivo(pdf.blob, pdf.nome, tituloDoArquivo(pdf.nome))
    if (como === 'cancelado' || como === 'sem-toque') {
      setPdfPronto(pdf)
      setAviso({
        texto:
          como === 'cancelado'
            ? 'Tudo salvo, mas o PDF ainda não foi enviado. Toque em Enviar o PDF quando quiser.'
            : 'Tudo salvo e o PDF está pronto. Toque em Enviar o PDF para abrir o WhatsApp.',
        salvo: true,
      })
      return
    }
    if (como === 'sem-suporte') baixarArquivo(pdf.blob, pdf.nome, 'application/pdf')
    setPdfPronto(null)
    registrar({
      dia,
      como: como === 'compartilhado' ? 'compartilhado' : 'baixado',
      por: quemFechou,
      fechamento: pdf.fechamento,
      relatorio: pdf.relatorio,
      vales: pdf.vales,
    })
  }

  /** Um botão só: confere, salva o que falta e entrega (manda o PDF ou copia a mensagem escrita). */
  async function entregar(acao: AcaoNoite, confirmado = false) {
    if (ocupadoRef.current) return
    setErro(null)
    setAviso(null)
    copia.limparAviso()
    const conferir = situacaoEnvio === 'enviado' ? [] : itensDe(acao)
    const faltas = conferir.filter((i) => i.tipo === 'falta')
    if (faltas.length > 0 || (!confirmado && conferir.length > 0)) {
      setPerguntando(acao)
      mostrarTopo()
      return
    }
    setAceitos((a) => [...a, ...conferir.map((i) => i.texto)])
    setPerguntando(null)
    if (acao === 'copiar' && (!r.vales || r.erroVales)) {
      r.onValesMudou({}) // busca de novo
      setErro('Não consegui buscar os vales do dia, e eles vão na mensagem. Confira a internet e toque de novo em Copiar mensagem.')
      mostrarTopo()
      return
    }
    ocupadoRef.current = true
    let copiou = false
    try {
      if (acao === 'copiar') {
        // Antes de salvar: o iPhone só deixa copiar logo depois do toque.
        copiou = await copia.copiar(escreverMensagem())
        r.onValesMudou({}) // confere os vales: se mudaram agora há pouco, a tela avisa que a mensagem mudou
        if (tudoSalvo) return
      }
      if (acao === 'enviar' && pdfValido) {
        await mandar(pdfValido)
        return
      }
      setEtapa('salvando')
      const salvo = await salvarTudo(acao)
      if (acao === 'copiar') {
        setAviso({ texto: salvo.texto, salvo: true })
        return
      }
      if (acao === 'salvar' || !salvo.relatorio) {
        const quando = semRelatorio ? 'Quando terminar o relatório' : semCaixa ? 'Quando terminar o fechamento' : 'Quando quiser'
        setAviso({ texto: `${salvo.texto} ${quando}, toque em Enviar.`, salvo: true })
        return
      }
      setEtapa('gerando')
      let pdf: PdfPronto
      try {
        pdf = await gerarPdf(salvo.caixa, salvo.relatorio)
      } catch (e) {
        throw new ErroAmigavel(`${salvo.texto} Mas o PDF não saiu: ${mensagemErro(e, 'toque em Enviar de novo.').replace('Nada foi salvo — confira', 'Confira')}`)
      }
      await mandar(pdf)
    } catch (e) {
      setErro((copiou ? mensagemErroDepoisDeCopiar : mensagemErro)(e, 'Não consegui salvar.'))
      if (acao === 'copiar') mostrarTopo()
    } finally {
      ocupadoRef.current = false
      setEtapa(null)
      // Quem copiou continua onde estava: o aviso aparece embaixo do botão.
      if (acao !== 'copiar') mostrarTopo()
    }
  }

  /** PDFs da impressora térmica (80 mm), com o que está na tela agora (não precisa ter salvado). */
  async function imprimir(oque: 'tudo' | 'recibo') {
    if (ocupadoRef.current) return
    setErro(null)
    setAviso(null)
    copia.limparAviso()
    ocupadoRef.current = true
    setEtapa('gerando')
    try {
      const caixa = semCaixa ? null : await f.sinc.situacaoAtualizada()
      const s = await r.sinc.situacaoAtualizada()
      const [pdf, valesDoDia] = await Promise.all([carregarPdf(), r.valesParaPdf(dia)])
      const relatorio = relatorioDoConteudo(comValoresDoFechamento(s.conteudo, caixa?.conteudo ?? null, quemFechou), TURNO, s.banco)
      const fechamentos = caixa ? comMarmitasDoRelatorio([fechamentoDoConteudo(caixa.conteudo, TURNO, caixa.banco)], [relatorio]) : []
      if (oque === 'recibo') pdf.gerarPdfFechamento(fechamentos[0])
      else pdf.imprimirDiaCompleto({ relatorio, fechamentos, vales: valesDoDia })
      // Com papel "Carta"/A4 a impressora térmica solta uma folha inteira de papel em branco.
      setAviso({ texto: DICA_PAPEL_80MM, salvo: false })
    } catch (e) {
      setErro(mensagemErro(e, 'Não consegui gerar a impressão.'))
    } finally {
      ocupadoRef.current = false
      setEtapa(null)
      mostrarTopo()
    }
  }

  const restaurado = [f.sinc.estado.restaurado?.salvoEm, r.sinc.estado.restaurado?.salvoEm].filter((x) => x !== undefined).sort().at(-1)
  const perguntas = perguntando && situacaoEnvio !== 'enviado' ? itensDe(perguntando) : []
  // Só falta a pessoa dizer que está certo (o que não deixa salvar já foi arrumado).
  const confirmar = perguntas.length > 0 && perguntas.every((i) => i.tipo === 'confira') ? perguntando : null

  return (
    <DestinoContext value={pulo && pulo.aba === aba ? pulo : null}>
      <main className="mx-auto max-w-2xl p-4 pb-44 lg:flex lg:h-dvh lg:max-w-none lg:flex-col lg:p-0" onKeyDown={enterVaiParaOProximo}>
        <div className="contents lg:mx-auto lg:grid lg:w-full lg:max-w-6xl lg:shrink-0 lg:grid-cols-[auto_minmax(0,29rem)] lg:items-center lg:justify-between lg:gap-x-6 lg:px-8 lg:pt-5 lg:pb-3">
          <div className="flex items-center justify-between gap-3 lg:justify-start lg:gap-4">
            <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 lg:text-xl lg:whitespace-nowrap xl:text-2xl dark:text-gray-50">Noite de {diaDaSemana(dia).replace('-feira', '')}</h1>
            <input
              type="date"
              required
              aria-label="Data"
              max={diaDoTurno(TURNO)}
              className="campo w-auto! shrink-0 px-2.5! font-medium"
              value={dia}
              onChange={(e) => void trocarDia(e.target.value)}
            />
          </div>
          <div className="mt-2 space-y-2 text-sm text-gray-600 empty:hidden lg:col-span-2 lg:row-start-2 dark:text-gray-300">
            {antiga && (
              <p className="font-medium text-amber-800 dark:text-amber-300">
                Você está na noite de {formatarDataBr(dia)}, não na de hoje.{' '}
                <Link to={ROTAS_NOITE.fechamento} replace className="font-semibold underline underline-offset-2">
                  Ir para a de hoje
                </Link>
              </p>
            )}
            <NotaMadrugada turno={TURNO} data={dia} />
            {buscando && <p role="status">Buscando o que já foi preenchido nesta noite...</p>}
            {vazia && !buscando && !antiga && (
              <p>
                {ladoALado
                  ? 'Preencha na ordem que quiser: tudo fica guardado sozinho. No fim, toque em Conferir e enviar.'
                  : 'Preencha na ordem que quiser, indo e voltando entre as abas: tudo fica guardado sozinho. No fim, confira e mande em Enviar.'}
              </p>
            )}
            {restaurado && <Continuando salvoEm={restaurado} temSalvo={f.jaSalvo || r.jaSalvo} onDescartar={descartar} />}
            <AvisosSincronia estado={f.sinc.estado} nome="fechamento" />
            <AvisosSincronia estado={r.sinc.estado} nome="relatório" />
          </div>
          <div ref={abaVista} aria-hidden className="mt-1 h-0 lg:hidden" />
          <AbasNoite
            atual={aba}
            ladoALado={ladoALado}
            busca={search}
            fechamento={situacaoFechamento}
            relatorio={situacaoRelatorio}
            envio={envio || envioConferido ? situacaoEnvio : 'buscando'}
            antiga={antiga}
          />
        </div>

        <div className="mt-1 lg:mx-auto lg:mt-0 lg:grid lg:min-h-0 lg:w-full lg:max-w-6xl lg:flex-1 lg:grid-cols-2 lg:gap-1 lg:px-6">
          <div role="region" aria-label="Fechamento" hidden={aba !== 'fechamento' && !ladoALado} className={COLUNA}>
            <TituloColuna numero={1}>Fechamento</TituloColuna>
            <BlocoLugar lugar="quem">
              <section className="cartao p-4">
                <EscolhaResponsavel titulo="Quem está fechando o caixa?" value={f.c.responsavel} onChange={trocarQuemFechou} />
              </section>
            </BlocoLugar>
            <CamposFechamento c={f.c} mudar={f.mudar} resultado={f.resultado} faltaSistema={faltaSistema} />
          </div>

          <div role="region" aria-label="Relatório" hidden={aba !== 'relatorio' && !ladoALado} className={COLUNA}>
            <TituloColuna numero={2}>Relatório</TituloColuna>
            <section className="cartao space-y-3 p-4">
              {perguntarNome && !ladoALado ? (
                <EscolhaResponsavel titulo="Quem está fechando o caixa?" value={f.c.responsavel} onChange={trocarQuemFechou} />
              ) : (
                // Lado a lado, o nome é escolhido na outra coluna.
                quemFechou && <QuemFezORelatorio quemFechou={quemFechou} responsavel={r.c.responsavel} onMudar={(responsavel) => r.mudar({ responsavel })} />
              )}
              <DadosDoFechamento
                titulo="Vem do fechamento, sem digitar de novo"
                valores={
                  semCaixa
                    ? null
                    : {
                        abertura: f.c.lc.dinheiroAbertura,
                        suprimento: f.c.suprimento,
                        suprimentoObs: f.c.suprimentoObs,
                        fechamento: f.c.lc.dinheiroFechamento,
                      }
                }
              >
                {semCaixa && (
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    A abertura, o suprimento e o fechamento do dinheiro aparecem aqui quando o fechamento for preenchido.
                  </p>
                )}
                {semCaixa && (r.c.aberturaCaixa > 0 || r.c.fechamentoCaixa > 0) && (
                  // Relatórios antigos tinham esses valores digitados neles.
                  <p className="text-xs text-gray-600 dark:text-gray-300">
                    Anotado antes neste relatório: abertura {formatarMoeda(r.c.aberturaCaixa)} · fechamento {formatarMoeda(r.c.fechamentoCaixa)}.
                  </p>
                )}
              </DadosDoFechamento>
            </section>
            <p className="px-1 text-sm text-gray-600 dark:text-gray-300">Abra e preencha só o que aconteceu. O que ficar vazio não sai no PDF.</p>
            <CamposRelatorio
              c={r.c}
              mudar={r.mudar}
              turno={TURNO}
              funcionarios={r.funcionarios}
              consumoTravado={r.consumoTravado}
              vales={r.vales}
              erroVales={r.erroVales}
              onValesMudou={r.onValesMudou}
              onValePelaMetade={setValePelaMetade}
              produtos={produtos}
              onContarEstoque={contarEstoque}
            />
          </div>

          <div ref={parteEnviar} role="region" aria-label="Enviar" hidden={aba !== 'enviar'} className={`${COLUNA} lg:col-span-2`}>
            {aba === 'enviar' && (
              <EnviarNoite
                f={f}
                r={r}
                vazia={vazia}
                buscando={buscando}
                perguntarNome={perguntarNome && !esperandoNuvem(f)}
                semCaixa={semCaixa}
                faltaSistema={faltaSistema}
                itens={itensDe(perguntando)}
                envio={envio}
                envioConferido={envioConferido}
                situacao={situacaoEnvio}
                antiga={antiga}
                faltaSalvar={faltaSalvar}
                tudoSalvo={tudoSalvo}
                perguntando={perguntando}
                ocupado={etapa !== null}
                erro={erro}
                aviso={aviso && !(aviso.salvo && faltaSalvar) ? aviso.texto : null}
                dono={papel !== 'noite'}
                produtosEstoque={produtos.nomes}
                mensagem={mensagem && faltaSistema ? escreverMensagem(true) : mensagem}
                copia={copia.situacao}
                jaCopiou={copia.jaCopiou}
                onIr={irOuContar}
                onNome={trocarQuemFechou}
                onSalvar={() => void entregar('salvar')}
                onImprimir={() => void imprimir('tudo')}
                onRecibo={() => void imprimir('recibo')}
              />
            )}
          </div>
        </div>

        <RodapeNoite
          aba={aba}
          ladoALado={ladoALado}
          f={f}
          r={r}
          internet={internet}
          semCaixa={semCaixa}
          semRelatorio={semRelatorio}
          vazia={vazia}
          buscando={buscando}
          faltaSistema={faltaSistema}
          tudoSalvo={tudoSalvo}
          etapa={etapa}
          naoSalvou={erro !== null && aba !== 'enviar'}
          confirmar={confirmar}
          textoEnviar={pdfValido ? 'Enviar o PDF' : situacaoEnvio === 'enviado' ? 'Enviar de novo' : tudoSalvo ? 'Enviar' : 'Salvar e enviar'}
          jaEnviado={situacaoEnvio === 'enviado'}
          copia={copia.situacao}
          buscandoMensagem={buscandoMensagem}
          onIr={irPara}
          onEnviar={() => void entregar('enviar')}
          onCopiar={() => void entregar('copiar')}
          onCorrigir={() => setPerguntando(null)}
          onConfirmar={(acao) => void entregar(acao, true)}
        />
      </main>
      {contando && (
        <ContagemEstoque
          dia={dia}
          linkDeHoje={antiga ? ROTA_ESTOQUE : null}
          linhas={produtos.nomes && montarLinhasEstoque(r.c.estoqueQuente.itens, produtos.nomes)}
          avisoProdutos={produtos.aviso}
          onContar={(estoqueQuente) => r.mudar({ estoqueQuente })}
          online={internet && r.sinc.estado.online}
          aEnviar={r.sinc.estado.aEnviar}
          conflitos={r.sinc.estado.chegou?.conflitos ?? []}
          onFechar={fecharContagem}
        />
      )}
    </DestinoContext>
  )
}

/** Computador: o nome de cada coluna, com o mesmo número da aba. */
function TituloColuna({ numero, children }: { numero: number; children: string }) {
  return (
    <h2 className="hidden items-center gap-2 px-1 text-base font-bold text-gray-900 lg:flex dark:text-gray-50">
      <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-marca-700 text-[13px] text-white">
        {numero}
      </span>
      {children}
    </h2>
  )
}

/** Quase sempre é a mesma pessoa que fechou o caixa: não pergunta de novo. */
function QuemFezORelatorio({ quemFechou, responsavel, onMudar }: { quemFechou: string; responsavel: string; onMudar: (nome: string) => void }) {
  const [trocando, setTrocando] = useState(false)
  // Mexeu no nome aqui: não volta sozinho para o de quem fechou o caixa enquanto escreve outro.
  const [mexeu, setMexeu] = useState(false)
  const quemFez = responsavel || (mexeu ? '' : quemFechou)
  if (!trocando && quemFez.trim() === quemFechou && quemFechou) {
    return (
      <p className="text-sm text-gray-700 dark:text-gray-200">
        Feito por <strong>{quemFechou}</strong>, que está no caixa.{' '}
        <button type="button" onClick={() => setTrocando(true)} className="font-semibold underline underline-offset-2">
          Foi outra pessoa
        </button>
      </p>
    )
  }
  return (
    <EscolhaResponsavel
      titulo="Quem está fazendo o relatório?"
      aberto={trocando}
      value={quemFez}
      onChange={(nome) => {
        setTrocando(true)
        setMexeu(true)
        onMudar(nome)
      }}
    />
  )
}

/** Reabriu a tela com coisas ainda não salvas: avisa que está tudo ali e deixa descartar. */
function Continuando({ salvoEm, temSalvo, onDescartar }: { salvoEm: string; temSalvo: boolean; onDescartar: () => Promise<void> }) {
  const [confirmando, setConfirmando] = useState(false)
  if (confirmando) {
    return (
      <div role="alertdialog" aria-label="Apagar o que não foi salvo?" className="cartao space-y-3 p-4 lg:max-w-xl">
        <p className="font-medium text-gray-900 dark:text-gray-100">
          {temSalvo
            ? 'Desfazer o que foi mudado nesta noite depois de salvar (no fechamento e no relatório)? Vale também para o outro aparelho.'
            : 'Apagar tudo o que foi preenchido nesta noite (no fechamento e no relatório)? Some também do outro aparelho.'}
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={() => setConfirmando(false)} className="botao-secundario min-h-11 flex-1">
            Não, continuar
          </button>
          <button type="button" onClick={() => void onDescartar()} className="botao-perigo min-h-11 flex-1">
            {temSalvo ? 'Sim, desfazer' : 'Sim, apagar'}
          </button>
        </div>
      </div>
    )
  }
  return (
    <p className="flex items-start gap-1.5 text-[13px]">
      <History size={15} className="mt-0.5 shrink-0" aria-hidden />
      <span>
        Continuando de onde você parou (guardado {formatarHoraRascunho(salvoEm)}).{' '}
        <button type="button" onClick={() => setConfirmando(true)} className="font-semibold underline underline-offset-2">
          {temSalvo ? 'Voltar ao que estava salvo' : 'Começar do zero'}
        </button>
      </span>
    </p>
  )
}

/**
 * Cada aba volta para a altura em que estava. Uma aba que ainda não foi aberta começa do início,
 * com a barra das abas no mesmo lugar da tela (sem pular). Devolve a referência do começo das abas.
 */
function useRolagemPorAba(aba: AbaNoite): RefObject<HTMLDivElement | null> {
  const inicio = useRef<HTMLDivElement>(null)
  const alturas = useRef<Partial<Record<AbaNoite, number>>>({})
  const atual = useRef(aba)
  useEffect(() => {
    const guardar = () => {
      alturas.current[atual.current] = window.scrollY
    }
    window.addEventListener('scroll', guardar, { passive: true })
    return () => window.removeEventListener('scroll', guardar)
  }, [])
  useLayoutEffect(() => {
    if (atual.current === aba) return
    const antes = alturas.current[atual.current] ?? 0
    atual.current = aba
    const comecoAbas = inicio.current ? inicio.current.getBoundingClientRect().top + window.scrollY : 0
    window.scrollTo(0, Math.max(alturas.current[aba] ?? 0, Math.min(antes, comecoAbas)))
  }, [aba])
  return inicio
}
