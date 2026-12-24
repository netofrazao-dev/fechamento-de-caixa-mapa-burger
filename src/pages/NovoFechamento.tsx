import { useCallback, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import CamposFechamento from '../components/CamposFechamento'
import { CaixaErro, PainelAvisos } from '../components/Avisos'
import { AvisosSincronia } from '../components/StatusSincronia'
import EscolhaResponsavel from '../components/EscolhaResponsavel'
import { CampoDia, RodapeFormulario } from '../components/FormularioAvulso'
import { Aviso, CabecalhoPagina, Carregando, Pagina } from '../components/ui'
import { calcularResultado, comMarmitasDoRelatorio, formatarMoeda, STATUS_LABEL } from '../lib/calculations'
import { buscarRelatorioDoDia } from '../lib/relatorioService'
import { buscarFechamentoPorId, buscarIdFechamento, normalizarFechamento } from '../lib/fechamentoService'
import { carregarPdf } from '../lib/pdfSobDemanda'
import { levarParaOutroDia } from '../lib/sincronia'
import { localNavegador } from '../lib/sincroniaSupabase'
import { chaveFechamentoDoDia, DOC_FECHAMENTO } from '../lib/documentos'
import { textoJuntou } from '../lib/mesclagem'
import { avisosFechamento, errosFechamento } from '../lib/conferencia'
import { dataValida } from '../lib/vales'
import { mensagemErro } from '../lib/erros'
import { useAuth } from '../lib/auth'
import { ROTAS } from '../lib/navegacao'
import { linkDaNoite } from '../lib/noite'
import { diaDoTurno, DO_TURNO, hojeDaLoja, parametroTurno, turnoDoFormulario } from '../lib/turno'
import { useAtualizarAoVoltar } from '../lib/useAtualizarAoVoltar'
import { useFormFechamento } from '../lib/useFormFechamento'
import type { NovoFechamentoInput } from '../types/fechamento'
import { formatarDataBr } from '../lib/datas'

const COR_STATUS_RODAPE = {
  fechou: 'text-green-700 dark:text-green-400',
  sobrou: 'text-blue-700 dark:text-blue-400',
  faltou: 'text-red-700 dark:text-red-400',
} as const

/**
 * Correção de um fechamento salvo (de qualquer dia) e dias antigos da manhã.
 * O fechamento da noite de hoje é feito na tela da noite (pages/Noite.tsx).
 */
export default function NovoFechamento() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const editando = Boolean(id)
  // Veio do relatório (para colocar um print, por exemplo): ao salvar ou cancelar, volta para ele.
  const voltarPara = (useLocation().state as { voltarPara?: string } | null)?.voltarPara
  const [searchParams] = useSearchParams()
  const dataInicial = searchParams.get('data')
  const { papel } = useAuth()
  const turnoDoLink = turnoDoFormulario(papel, searchParams.get('turno'))
  // Muda sozinho quando o dia vira, mas só se não há nada digitado sem salvar (senão a tela esvaziaria).
  const [diaPadrao, setDiaPadrao] = useState(() => diaDoTurno(turnoDoLink))
  // Fechamento novo: o dia vem do link (ou é o do turno). Cada dia tem um rascunho só, o mesmo no PC e no celular.
  const diaDoLink = dataInicial && dataValida(dataInicial) ? dataInicial : diaPadrao

  const { c, mudar, turno, registro, dataDocumento, sinc, jaSalvo, pronto, erroCarregar, resultado, recentes } = useFormFechamento({
    id,
    dia: diaDoLink,
    turno: turnoDoLink,
  })
  const { data } = c
  const [faltaNome, setFaltaNome] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [duplicadoId, setDuplicadoId] = useState<string | null>(null)
  const [pendencia, setPendencia] = useState<{ avisos: string[]; chave: string } | null>(null)
  const salvandoRef = useRef(false)
  const alertasRef = useRef<HTMLDivElement>(null)
  const responsavelRef = useRef<HTMLDivElement>(null)

  // Tela que ficou aberta de um dia para o outro: passa para o dia novo só se não há nada sem salvar.
  useAtualizarAoVoltar(() => {
    const dia = diaDoTurno(turno)
    if (!editando && dia !== diaPadrao && sinc.estado.pronto && !sinc.estado.pendente) setDiaPadrao(dia)
  }, 15_000)

  /** O que é conferido antes de salvar (os prints não entram na conferência). */
  const montarInput = (): NovoFechamentoInput => ({ ...c, turno, imagem1: undefined, imagem2: undefined })

  function mostrarAlertas() {
    requestAnimationFrame(() => alertasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
  }

  /** Fechamento novo: trocar a data abre o fechamento daquele dia (levando junto o que foi preenchido aqui). */
  async function trocarDia(dia: string) {
    if (!dataValida(dia) || dia > diaDoTurno(turno) || dia === dataDocumento) return
    let levar = !jaSalvo && sinc.estado.pendente
    if (levar) {
      try {
        // Se o outro dia já tem fechamento salvo, abre ele e deixa o que foi preenchido guardado neste dia.
        levar = !(await buscarIdFechamento(dia, turno))
      } catch {
        levar = false
      }
    }
    if (levar) {
      levarParaOutroDia(localNavegador, DOC_FECHAMENTO, chaveFechamentoDoDia(dia, turno), dia, c)
      await sinc.descartar()
    }
    navigate(`/novo?data=${dia}${parametroTurno(turno)}`, { replace: true })
  }

  async function salvar(confirmado = false) {
    if (salvandoRef.current) return
    setErro(null)
    setDuplicadoId(null)

    // Sem o nome não salva (os fechamentos antigos, já salvos sem nome, continuam podendo ser corrigidos).
    if (!jaSalvo && !c.responsavel.trim()) {
      setFaltaNome(true)
      requestAnimationFrame(() => responsavelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      return
    }

    const input = normalizarFechamento(montarInput())
    const erros = errosFechamento(montarInput())
    if (erros.length > 0) {
      setErro(erros.join(' '))
      mostrarAlertas()
      return
    }

    const chave = JSON.stringify(input)
    if (!confirmado) {
      const avisos = avisosFechamento(input, calcularResultado(input), diaDoTurno(turno), recentes.filter((x) => x.id !== id))
      if (avisos.length > 0) {
        setPendencia({ avisos, chave })
        mostrarAlertas()
        return
      }
    }
    setPendencia(null)

    salvandoRef.current = true
    setSalvando(true)
    try {
      // Editando com a data trocada: não deixa cair em cima de outro fechamento.
      if (id && registro && input.data !== registro.data) {
        const existente = await buscarIdFechamento(input.data, input.turno, id)
        if (existente) {
          setDuplicadoId(existente)
          setErro(`Já existe um fechamento salvo para ${formatarDataBr(input.data)}.`)
          mostrarAlertas()
          return
        }
      }

      // Junta com o que o outro aparelho fez e grava só se ninguém gravou no meio.
      const r = await sinc.salvar()
      const aviso = textoJuntou(r.juntou, r.conflitos)
      if (id) {
        if (voltarPara) navigate(voltarPara, { state: { fechamento: `Alterações do fechamento salvas.${aviso ? ` ${aviso}` : ''}` } })
        else navigate(`/fechamento/${id}`, { state: { salvo: `Alterações salvas.${aviso ? ` ${aviso}` : ''}` } })
        return
      }
      let pdfBaixado = false
      try {
        const [fechamento, pdf, relatorio] = await Promise.all([
          buscarFechamentoPorId(r.registro.id),
          carregarPdf(),
          buscarRelatorioDoDia(r.registro.data, turno).catch(() => null),
        ])
        // Marmitas do recibo: as contadas no relatório do dia.
        pdf.gerarPdfFechamento(comMarmitasDoRelatorio([fechamento], relatorio ? [relatorio] : [])[0])
        pdfBaixado = true
      } catch {
        // Salvo mesmo sem PDF; dá pra gerar depois na tela do fechamento.
      }
      navigate(`/fechamento/${r.registro.id}`, { state: { salvo: `Fechamento salvo.${aviso ? ` ${aviso}` : ''}`, pdfBaixado } })
    } catch (e) {
      setErro(mensagemErro(e, 'Não consegui salvar o fechamento.'))
      mostrarAlertas()
    } finally {
      salvandoRef.current = false
      setSalvando(false)
    }
  }

  const descartarAlteracoes = useCallback(async () => {
    await sinc.descartar()
    window.location.reload()
  }, [sinc])

  const voltar = !editando || erroCarregar ? { para: ROTAS.historico, texto: 'Voltar ao histórico' } : { para: voltarPara ?? `/fechamento/${id}`, texto: 'Cancelar edição' }
  if (!pronto || erroCarregar) {
    return (
      <Pagina>
        <CabecalhoPagina titulo={editando ? 'Editar fechamento' : 'Fechamento'} voltar={voltar} />
        {erroCarregar ? <CaixaErro>{erroCarregar}</CaixaErro> : <Carregando linhas={5} />}
      </Pagina>
    )
  }

  // A noite de hoje, para quem está no caixa, é sempre na tela da noite (com o relatório e o envio juntos).
  if (editando && papel === 'noite' && registro?.data === hojeDaLoja()) return <Navigate to={linkDaNoite('fechamento', registro.data)} replace />

  // A confirmação só vale para os mesmos dados que foram conferidos.
  const avisosVisiveis =
    pendencia && pendencia.chave === JSON.stringify(normalizarFechamento(montarInput())) ? pendencia.avisos : null

  return (
    <Pagina rodape>
      <CabecalhoPagina
        titulo={editando ? `Editar fechamento ${DO_TURNO[turno]}` : `Fechamento ${DO_TURNO[turno]}${jaSalvo ? ` de ${formatarDataBr(data)}` : ''}`}
        subtitulo={editando ? 'Corrija o que precisar e toque em Salvar alterações.' : 'Preencha de cima para baixo. O resultado aparece embaixo, na hora.'}
        voltar={voltar}
      />

      <AvisosSincronia estado={sinc.estado} nome="fechamento" onDescartar={descartarAlteracoes} />

      <section aria-label="Dia e responsável" className="cartao space-y-3 p-4">
        <CampoDia rotulo="Data do fechamento" turno={turno} data={data} onChange={(dia) => (editando ? mudar({ data: dia }) : void trocarDia(dia))} />
        {!editando && jaSalvo && sinc.estado.banco && (
          <Aviso tom="info">
            Este dia já tem fechamento salvo (antes ou no outro aparelho): você está continuando ele. O que mudar aqui é juntado quando salvar.{' '}
            <Link to={`/fechamento/${sinc.estado.banco.id}`} className="font-semibold underline">
              Ver o fechamento salvo
            </Link>
          </Aviso>
        )}
        <div ref={responsavelRef} className="scroll-mt-24">
          <EscolhaResponsavel
            titulo="Quem está fechando o caixa?"
            value={c.responsavel}
            onChange={(responsavel) => {
              mudar({ responsavel })
              setFaltaNome(false)
            }}
            erro={faltaNome ? 'Toque no nome de quem está fechando o caixa e salve de novo.' : null}
          />
        </div>
      </section>

      <CamposFechamento c={c} mudar={mudar} resultado={resultado} />

      <div ref={alertasRef} className="scroll-mb-44 space-y-3 empty:hidden">
        {erro && (
          <CaixaErro>
            {erro}{' '}
            {duplicadoId && (
              <Link to={`/fechamento/${duplicadoId}`} className="font-semibold underline">
                Abrir o fechamento existente
              </Link>
            )}
          </CaixaErro>
        )}
        {avisosVisiveis && (
          <PainelAvisos avisos={avisosVisiveis} ocupado={salvando} onCorrigir={() => setPendencia(null)} onConfirmar={() => salvar(true)} />
        )}
      </div>

      <RodapeFormulario sinc={sinc}>
        <p className="flex items-center justify-between gap-3 px-1 text-xs lg:text-[13px]">
          <span className="text-gray-600 dark:text-gray-300">
            Caixa {formatarMoeda(resultado.totalCaixa)} · Sistema {formatarMoeda(resultado.totalSistema)}
          </span>
          <span className={`text-right font-bold ${COR_STATUS_RODAPE[resultado.status]}`}>
            {STATUS_LABEL[resultado.status]}
            {resultado.status !== 'fechou' && ` ${formatarMoeda(Math.abs(resultado.diferencaFinal))}`}
          </span>
        </p>
        <button type="button" disabled={salvando} onClick={() => salvar()} className="botao-primario min-h-12 w-full text-sm">
          {salvando ? 'Salvando...' : editando ? 'Salvar alterações' : 'Salvar e gerar PDF'}
        </button>
      </RodapeFormulario>
    </Pagina>
  )
}
