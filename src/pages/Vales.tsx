import { useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ArrowRight, FileDown, History, Pencil, Plus, RotateCcw, Sheet, Trash2, Wallet } from 'lucide-react'
import { CaixaErro } from '../components/Avisos'
import { Lancamento, LinhaPessoa, TravaDoMes } from '../components/ContaDoMes'
import ExcluirVale from '../components/ExcluirVale'
import { Abas, Aviso, Bloco, CabecalhoPagina, Carregando, NumeroDestaque, Pagina, SeletorMes, Vazio } from '../components/ui'
import { buscarAcerto } from '../lib/acertoService'
import { baixarArquivo } from '../lib/arquivos'
import { formatarMoeda } from '../lib/calculations'
import { formatarDataHora, formatarDiaMes } from '../lib/datas'
import { abasDosFuncionarios } from '../lib/navegacao'
import { carregarPdf } from '../lib/pdfSobDemanda'
import { plural } from '../lib/texto'
import { mesDaLoja } from '../lib/turno'
import { useEsquecerAvisoDaNavegacao } from '../lib/useAtualizarAoVoltar'
import { useDados } from '../lib/useDados'
import { buscarFechamentoDoMes, fecharMesVales, listarHistoricoDoMes, listarValesDoMes, mensagemDeErro, reabrirMesVales, restaurarVale } from '../lib/valeService'
import { agruparPorFuncionario, descreverHistorico, gerarCsvVales, mesValido, nomeMes, paraCentavos, totalDosGrupos, type GrupoFuncionario } from '../lib/vales'
import type { MesValesFechado, Vale } from '../types/fechamento'

interface Dados {
  vales: Vale[]
  fechamento: MesValesFechado | null
  /** O mês foi fechado pelo Acerto (aí só reabre por lá). */
  peloAcerto: boolean
}

/** Adiantamentos do mês, por funcionário. */
export default function Vales() {
  const [params, setParams] = useSearchParams()
  const mesUrl = params.get('mes')
  const mes = mesUrl && mesValido(mesUrl) ? mesUrl : mesDaLoja()
  const { dados, erro, carregando, recarregar, trocar } = useDados<Dados>(
    `vales|${mes}`,
    async () => {
      const [vales, fechamento, acerto] = await Promise.all([listarValesDoMes(mes), buscarFechamentoDoMes(mes), buscarAcerto(mes).catch(() => null)])
      return { vales, fechamento, peloAcerto: Boolean(acerto) }
    },
    { erro: 'Não consegui carregar os vales.' },
  )
  const salvo = (useLocation().state as { salvo?: string } | null)?.salvo
  useEsquecerAvisoDaNavegacao(Boolean(salvo))

  return (
    <Pagina larga>
      <Abas soCelular rotulo="Vales e acerto" abas={abasDosFuncionarios(mes)} atual="/vales" />
      <CabecalhoPagina
        titulo="Vales"
        subtitulo="Adiantamentos descontados do salário."
        acao={
          dados &&
          !dados.fechamento && (
            <Link to={`/vales/novo?mes=${mes}`} className="botao-primario flex min-h-11 items-center gap-1.5 px-4 text-sm">
              <Plus size={18} aria-hidden /> Novo vale
            </Link>
          )
        }
      />
      <SeletorMes mes={mes} nome={nomeMes(mes)} onTrocar={(novo) => mesValido(novo) && setParams({ mes: novo }, { replace: true })} />
      {salvo && <Aviso tom="sucesso">{salvo}</Aviso>}
      {erro && <CaixaErro onTentarDeNovo={recarregar}>{erro}</CaixaErro>}
      {carregando && <Carregando destaque linhas={4} />}
      {dados && (
        <DoMes
          key={mes}
          mes={mes}
          dados={dados}
          onMudou={(vale) => {
            // O que mudou aqui aparece na hora; a busca confere com o banco.
            if (vale) trocar({ ...dados, vales: dados.vales.map((v) => (v.id === vale.id ? vale : v)) })
            recarregar()
          }}
        />
      )}
    </Pagina>
  )
}

function DoMes({ mes, dados, onMudou }: { mes: string; dados: Dados; onMudou: (vale?: Vale) => void }) {
  const { vales, fechamento, peloAcerto } = dados
  const grupos = useMemo(() => agruparPorFuncionario(vales).sort((a, b) => b.total - a.total), [vales])
  const excluidos = vales.filter((v) => v.excluidoEm)
  const [erro, setErro] = useState<string | null>(null)
  const [restaurando, setRestaurando] = useState(false)
  const nome = nomeMes(mes).split(' de ')[0]

  async function exportarPdf(somente?: GrupoFuncionario) {
    setErro(null)
    try {
      const pdf = await carregarPdf()
      pdf.gerarPdfValesMensal({
        mes,
        grupos: (somente ? [somente] : agruparPorFuncionario(vales)).map((g) => ({
          funcionario: g.funcionario,
          total: g.total,
          quantidade: g.quantidade,
          vales: g.vales.map((v) => ({ data: v.data, valor: v.valor, observacao: v.observacao })),
        })),
        fechadoEm: fechamento?.fechadoEm ?? null,
        somenteExtratos: Boolean(somente),
      })
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não consegui gerar o PDF (sem internet?).'))
    }
  }

  async function restaurar(v: Vale) {
    if (restaurando) return
    setRestaurando(true)
    setErro(null)
    try {
      onMudou(await restaurarVale(v.id))
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não consegui restaurar o vale.'))
    } finally {
      setRestaurando(false)
    }
  }

  return (
    <>
      {erro && <CaixaErro>{erro}</CaixaErro>}
      {grupos.length > 0 && (
        <section aria-label="Total do mês" className="cartao-destaque space-y-3.5 p-4 lg:flex lg:items-end lg:justify-between lg:gap-8 lg:space-y-0 lg:p-5">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 lg:flex lg:items-end lg:gap-12">
            <div className="col-span-2">
              <NumeroDestaque grande rotulo={`Total de vales em ${nome}`} valor={formatarMoeda(totalDosGrupos(grupos))} />
            </div>
            <NumeroDestaque rotulo="Vales" valor={vales.length - excluidos.length} />
            <NumeroDestaque rotulo="Funcionários" valor={grupos.length} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => exportarPdf()} className="botao-claro">
              <FileDown size={16} aria-hidden /> PDF com assinaturas
            </button>
            <button type="button" onClick={() => baixarArquivo(gerarCsvVales(mes, vales), `vales_${mes}.csv`, 'text/csv;charset=utf-8')} className="botao-claro">
              <Sheet size={16} aria-hidden /> Planilha
            </button>
          </div>
        </section>
      )}

      <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-4 lg:space-y-0">
        {grupos.length === 0 ? (
          <Vazio icone={Wallet} titulo={`Nenhum vale em ${nome}`}>
            {fechamento ? 'O mês está fechado.' : 'Toque em “Novo vale” para lançar. O vale lançado no relatório da noite também aparece aqui.'}
          </Vazio>
        ) : (
          <section aria-label="Vales por funcionário" className="cartao divide-y divide-gray-100 overflow-hidden dark:divide-gray-800">
            {grupos.map((g) => (
              <LinhaPessoa key={g.chave} nome={g.funcionario} detalhe={plural(g.quantidade, 'vale')} partes={[{ nome: 'Vales', valor: g.total }]} maior={grupos[0].total}>
                <div className="space-y-1">
                  {g.vales.map((v) => (
                    <LinhaVale key={v.id} vale={v} mes={mes} travado={Boolean(fechamento)} onMudou={onMudou} />
                  ))}
                </div>
                <button type="button" onClick={() => exportarPdf(g)} className="flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-gray-700 hover:underline dark:text-gray-200">
                  <FileDown size={15} aria-hidden /> Extrato de {g.funcionario} (PDF)
                </button>
              </LinhaPessoa>
            ))}
          </section>
        )}

        <div className="space-y-3 lg:space-y-4">
          {fechamento && peloAcerto ? (
            <Aviso tom="info">
              <p>
                <strong>Mês fechado em {formatarDataHora(fechamento.fechadoEm)}</strong> pelo acerto: os vales de {nome} estão travados. Para corrigir, reabra o acerto.
              </p>
              <IrParaAcerto mes={mes}>Ver o acerto de {nome}</IrParaAcerto>
            </Aviso>
          ) : (
            <TravaDoMes
              mes={mes}
              oQue="os vales"
              discreto={!fechamento}
              fechado={
                fechamento && {
                  em: fechamento.fechadoEm,
                  frase: `Total de ${formatarMoeda(fechamento.total)} em ${plural(fechamento.quantidade, 'vale')}. Ninguém consegue lançar, editar nem excluir vales deste mês.`,
                  observacao: fechamento.observacao,
                }
              }
              divergencias={fechamento ? divergencias(fechamento, grupos) : []}
              pessoas={grupos.map((g) => ({ nome: g.funcionario, total: g.total }))}
              onFechar={(observacao) => fecharMesVales(mes, observacao)}
              onReabrir={(motivo) => reabrirMesVales(mes, motivo)}
              onMudou={() => onMudou()}
            >
              <p className="text-sm text-gray-700 dark:text-gray-200">
                Na hora de descontar do salário, use o <strong>Acerto do mês</strong>: ele soma os vales com o consumo na loja e fecha os dois juntos.
              </p>
              <IrParaAcerto mes={mes}>Ir para o acerto de {nome}</IrParaAcerto>
            </TravaDoMes>
          )}

          {excluidos.length > 0 && (
            <Bloco recolhe="sempre" icone={Trash2} titulo={`Vales excluídos em ${nome} (${excluidos.length})`}>
              <ul className="space-y-3 text-sm">
                {excluidos.map((v) => (
                  <li key={v.id} className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-gray-900 dark:text-gray-100">
                        {formatarDiaMes(v.data)} · {v.funcionario} · <span className="line-through">{formatarMoeda(v.valor)}</span>
                      </p>
                      <p className="text-xs text-gray-600 dark:text-gray-300">
                        Motivo: {v.motivoExclusao ?? '-'}
                        {v.excluidoEm && ` · ${formatarDataHora(v.excluidoEm)}`}
                      </p>
                    </div>
                    {!fechamento && (
                      <button type="button" disabled={restaurando} onClick={() => restaurar(v)} className="botao-secundario inline-flex min-h-9 shrink-0 items-center gap-1.5 px-3 text-[13px]">
                        <RotateCcw size={14} aria-hidden /> Restaurar
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </Bloco>
          )}
          <Alteracoes mes={mes} marca={`${fechamento?.fechadoEm}|${vales.map((v) => v.updatedAt ?? v.createdAt).join()}`} />
        </div>
      </div>
    </>
  )
}

function IrParaAcerto({ mes, children }: { mes: string; children: ReactNode }) {
  return (
    <Link to={`/acerto?mes=${mes}`} className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-gray-900 shadow-sm hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-50 dark:hover:bg-gray-700">
      {children} <ArrowRight size={16} aria-hidden />
    </Link>
  )
}

function LinhaVale({ vale, mes, travado, onMudou }: { vale: Vale; mes: string; travado: boolean; onMudou: (vale: Vale) => void }) {
  const [excluindo, setExcluindo] = useState(false)
  const qual = `vale de ${formatarMoeda(vale.valor)} de ${vale.funcionario}`
  const botao = 'flex h-10 w-9 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-200/70 dark:text-gray-300 dark:hover:bg-gray-800'
  return (
    <div className="space-y-2">
      <Lancamento data={vale.data} texto={vale.observacao} valor={vale.valor}>
        {!travado && (
          <span className="-mr-2 flex shrink-0">
            <Link to={`/vales/${vale.id}/editar?mes=${mes}`} className={botao} aria-label={`Editar ${qual}`} title="Editar">
              <Pencil size={16} />
            </Link>
            <button type="button" onClick={() => setExcluindo(!excluindo)} aria-expanded={excluindo} className={botao} aria-label={`Excluir ${qual}`} title="Excluir">
              <Trash2 size={16} />
            </button>
          </span>
        )}
      </Lancamento>
      {excluindo && <ExcluirVale vale={vale} onExcluido={onMudou} onCancelar={() => setExcluindo(false)} />}
    </div>
  )
}

/** O que foi fechado bate com os vales de agora? */
function divergencias(fechamento: MesValesFechado, grupos: GrupoFuncionario[]): string[] {
  const atuais = new Map(grupos.map((g) => [g.funcionarioId ?? g.chave, g]))
  const problemas: string[] = []
  for (const r of fechamento.resumo) {
    const g = atuais.get(r.funcionarioId ?? '')
    if (!g || paraCentavos(g.total) !== paraCentavos(r.total)) {
      problemas.push(`${r.funcionario}: fechado com ${formatarMoeda(r.total)}, hoje ${formatarMoeda(g?.total ?? 0)}`)
    }
    atuais.delete(r.funcionarioId ?? '')
  }
  for (const g of atuais.values()) problemas.push(`${g.funcionario}: não estava no fechamento, hoje ${formatarMoeda(g.total)}`)
  return problemas
}

/** Quem mexeu em quê nos vales do mês (buscado só quando a pessoa abre). `marca` muda quando algum vale muda. */
function Alteracoes({ mes, marca }: { mes: string; marca: string }) {
  const [aberto, setAberto] = useState(false)
  const { dados, erro } = useDados(aberto ? `vales-historico|${mes}|${marca}` : null, () => listarHistoricoDoMes(mes), { erro: 'Não consegui carregar as alterações.' })
  return (
    <Bloco recolhe="sempre" onAbrir={() => setAberto(true)} icone={History} titulo="Histórico de alterações">
      {erro && <CaixaErro>{erro}</CaixaErro>}
      {!dados && !erro && <p className="text-sm text-gray-600 dark:text-gray-300">Carregando...</p>}
      {dados?.length === 0 && <p className="text-sm text-gray-600 dark:text-gray-300">Nenhuma alteração neste mês.</p>}
      {dados && dados.length > 0 && (
        <ul className="space-y-2.5 text-sm">
          {dados.map((h) => {
            const { titulo, descricao } = descreverHistorico(h)
            return (
              <li key={h.id}>
                <p className="font-semibold text-gray-900 dark:text-gray-100">
                  {titulo} <span className="font-normal text-gray-600 dark:text-gray-300">· {formatarDataHora(h.registradoEm)}</span>
                </p>
                <p className="text-gray-600 dark:text-gray-300">{descricao}</p>
              </li>
            )
          })}
        </ul>
      )}
    </Bloco>
  )
}
