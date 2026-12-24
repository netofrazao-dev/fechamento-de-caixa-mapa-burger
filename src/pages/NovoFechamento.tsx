import { useCallback, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Info } from 'lucide-react'
import CamposFechamento from '../components/CamposFechamento'
import { CaixaErro, PainelAvisos } from '../components/Avisos'
import { AvisoConflitos, AvisosSincronia, LinhaSincronia } from '../components/StatusSincronia'
import EscolhaResponsavel from '../components/EscolhaResponsavel'
import NotaMadrugada from '../components/NotaMadrugada'
import { SeloManha } from '../components/ui'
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
import { linkDaNoite } from '../lib/noite'
import { diaDoTurno, DO_TURNO, hojeDaLoja, parametroTurno, turnoDoFormulario } from '../lib/turno'
import { useAtualizarAoVoltar } from '../lib/useAtualizarAoVoltar'
import { useFormFechamento } from '../lib/useFormFechamento'
import type { NovoFechamentoInput } from '../types/fechamento'
import { diaDaSemana, formatarDataBr } from '../lib/datas'

const COR_STATUS_RODAPE = {
  fechou: 'text-green-700 dark:text-green-400',
  sobrou: 'text-blue-600 dark:text-blue-400',
  faltou: 'text-red-600 dark:text-red-400',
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
      setErro(mensagemErro(e, 'Erro ao salvar o fechamento.'))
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

  if (!pronto) {
    return <div className="max-w-2xl mx-auto p-4 text-sm text-gray-400 dark:text-gray-500">Carregando...</div>
  }
  if (erroCarregar) {
    return (
      <div className="max-w-2xl mx-auto p-4 space-y-3">
        <Link to="/historico" className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-gray-900 px-3 py-1.5 text-sm font-semibold text-gray-700 dark:text-gray-200 shadow-sm hover:bg-gray-50 dark:hover:bg-gray-800">
          ← Voltar ao histórico
        </Link>
        <CaixaErro>{erroCarregar}</CaixaErro>
      </div>
    )
  }

  // A noite de hoje, para quem está no caixa, é sempre na tela da noite (com o relatório e o envio juntos).
  if (editando && papel === 'noite' && registro?.data === hojeDaLoja()) return <Navigate to={linkDaNoite('fechamento', registro.data)} replace />

  // A confirmação só vale para os mesmos dados que foram conferidos.
  const avisosVisiveis =
    pendencia && pendencia.chave === JSON.stringify(normalizarFechamento(montarInput())) ? pendencia.avisos : null
  const semana = diaDaSemana(data)

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-3 pb-44">
      {editando && (
        <Link to={voltarPara ?? `/fechamento/${id}`} className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-gray-900 px-3 py-1.5 text-sm font-semibold text-gray-700 dark:text-gray-200 shadow-sm hover:bg-gray-50 dark:hover:bg-gray-800">
          ← Cancelar edição
        </Link>
      )}
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-gray-50">
          {editando
            ? `Editar fechamento ${DO_TURNO[turno]}`
            : jaSalvo
              ? `Fechamento ${DO_TURNO[turno]} de ${formatarDataBr(data)}`
              : `Fechamento ${DO_TURNO[turno]}`}
        </h1>
        {!editando && (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Preencha de cima para baixo — o resultado aparece embaixo, na hora.
          </p>
        )}
      </header>

      <AvisosSincronia estado={sinc.estado} nome="fechamento" onDescartar={descartarAlteracoes} />

      <section className="rounded-2xl bg-white dark:bg-gray-900 shadow-sm p-4 space-y-3">
        {turno === 'manha' && <SeloManha />}
        <label className="flex flex-col gap-1">
          <span className="text-[13px] font-medium text-gray-600 dark:text-gray-300">Data do fechamento</span>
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
        {!editando && jaSalvo && sinc.estado.banco && (
          <p className="flex gap-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900/70 px-3.5 py-2.5 text-sm text-sky-900 dark:text-sky-200">
            <Info size={16} className="shrink-0 mt-0.5" />
            <span>
              Este dia já tem fechamento salvo (antes ou no outro aparelho): você está continuando ele. O que mudar aqui é
              juntado quando salvar.{' '}
              <Link to={`/fechamento/${sinc.estado.banco.id}`} className="font-semibold underline">
                Ver o fechamento salvo
              </Link>
            </span>
          </p>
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

      <div ref={alertasRef} className="space-y-3 scroll-mb-44">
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
          <PainelAvisos
            avisos={avisosVisiveis}
            ocupado={salvando}
            onCorrigir={() => setPendencia(null)}
            onConfirmar={() => salvar(true)}
          />
        )}
      </div>

      <div className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom))] left-0 right-0 z-10 bg-white/95 dark:bg-gray-900/95 backdrop-blur border-t border-gray-100 dark:border-gray-800 p-3">
        <div className="max-w-2xl mx-auto space-y-2">
          <AvisoConflitos sincs={[sinc]} />
          <div className="px-1 min-h-[1rem]">
            <LinhaSincronia estado={sinc.estado} />
          </div>
          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-gray-500 dark:text-gray-400">
              Caixa {formatarMoeda(resultado.totalCaixa)} · Sistema {formatarMoeda(resultado.totalSistema)}
            </span>
            <span className={`font-semibold ${COR_STATUS_RODAPE[resultado.status]}`}>
              {STATUS_LABEL[resultado.status]}
              {resultado.status !== 'fechou' && ` ${formatarMoeda(Math.abs(resultado.diferencaFinal))}`}
            </span>
          </div>
          <button
            type="button"
            disabled={salvando}
            onClick={() => salvar()}
            className="w-full rounded-xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 py-3 text-white text-sm font-semibold disabled:opacity-50"
          >
            {salvando ? 'Salvando...' : editando ? 'Salvar alterações' : 'Salvar e gerar PDF'}
          </button>
        </div>
      </div>
    </div>
  )
}
