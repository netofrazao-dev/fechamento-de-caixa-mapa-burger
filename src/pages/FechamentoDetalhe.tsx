import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Banknote, CheckCircle2, ChevronDown, FileDown, FileText, History, Image as ImageIcon, Pencil, PieChart, Scale, Smartphone, Store, TrendingUp, UtensilsCrossed, type LucideIcon } from 'lucide-react'
import { buscarFechamentoPorId, excluirFechamento } from '../lib/fechamentoService'
import { buscarRelatorioDoDia } from '../lib/relatorioService'
import { listarValesDoDia } from '../lib/valeService'
import { resumoSangrias } from '../lib/sangrias'
import { listarAuditoria } from '../lib/auditoriaService'
import { mudancasFechamento, ROTULO_OPERACAO_AUDITORIA } from '../lib/auditoria'
import { formatarMoeda, STATUS_COLOR, STATUS_LABEL, totalMarmitas, totalVendasDoDia, vendasDoBrendi } from '../lib/calculations'
import { carregarPdf, DICA_PAPEL_80MM } from '../lib/pdfSobDemanda'
import { mensagemErro } from '../lib/erros'
import { useAtualizacaoAutomatica, useEsquecerAvisoDaNavegacao, veioDaAtualizacao } from '../lib/useAtualizarAoVoltar'
import { diaDaSemana, formatarDataBr, formatarDataHora } from '../lib/datas'
import { somarValores } from '../lib/vales'
import { useAuth } from '../lib/auth'
import { DO_TURNO, parametroTurno } from '../lib/turno'
import { BotaoExcluir, CaixaErro } from '../components/Avisos'
import BarrasHorizontais from '../components/graficos/BarrasHorizontais'
import { IconeBloco, SeloManha } from '../components/ui'
import MiniaturasPrints from '../components/MiniaturasPrints'
import { listaDePrints } from '../lib/prints'
import { usePrintsDoFechamento } from '../lib/usePrintsDoFechamento'
import { formasDePagamento, notaDinheiroGaveta } from '../lib/relatorioResumo'
import type { Fechamento, MarmitaItem, RegistroAuditoria, Sangria, Vale } from '../types/fechamento'

export default function FechamentoDetalhe() {
  const { id } = useParams<{ id: string }>()
  const { papel } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const estado = location.state as { salvo?: string; pdfBaixado?: boolean } | null
  const salvo = estado?.salvo
  // "Fechamento salvo." vindo da navegação não volta ao recarregar a página.
  useEsquecerAvisoDaNavegacao(Boolean(salvo))

  const [f, setF] = useState<Fechamento | null>(null)
  const prints = listaDePrints(usePrintsDoFechamento(f).prints)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  // Fechamento novo já baixa o recibo ao salvar: mostra a dica do papel junto.
  const [dica, setDica] = useState<string | null>(() => (estado?.pdfBaixado ? DICA_PAPEL_80MM : null))
  const [relatorioId, setRelatorioId] = useState<string | null | undefined>(undefined)
  // Sangrias e vales do dia (ficam no relatório do dia e na tabela de vales).
  const [doDia, setDoDia] = useState<{ sangrias: Sangria[]; vales: Vale[]; marmitas: MarmitaItem[] } | null>(null)
  const [auditoria, setAuditoria] = useState<RegistroAuditoria[] | null>(null)
  const [verAuditoria, setVerAuditoria] = useState(false)
  // Atualiza sozinho ao voltar para a tela (pode ter sido alterado no outro aparelho).
  const versaoAuto = useAtualizacaoAutomatica()
  const vistaAuto = useRef(versaoAuto)

  useEffect(() => {
    if (!id) return
    let ativo = true
    // Atualização automática que falhar não mexe na tela.
    const automatica = veioDaAtualizacao(vistaAuto, versaoAuto)
    buscarFechamentoPorId(id)
      .then((fech) => {
        if (!ativo) return
        setF(fech)
        Promise.all([
          // Relatório e vales do mesmo dia E turno deste fechamento.
          automatica ? buscarRelatorioDoDia(fech.data, fech.turno) : buscarRelatorioDoDia(fech.data, fech.turno).catch(() => null),
          automatica ? listarValesDoDia(fech.data, fech.turno) : listarValesDoDia(fech.data, fech.turno).catch(() => [] as Vale[]),
        ])
          .then(([rel, vales]) => {
            if (!ativo) return
            setRelatorioId(rel?.id ?? null)
            setDoDia({ sangrias: rel?.sangrias ?? [], vales, marmitas: rel?.marmitas ?? [] })
          })
          .catch(() => undefined)
      })
      .catch((e) => ativo && !automatica && setErro(mensagemErro(e, 'Erro ao carregar o fechamento.')))
    return () => {
      ativo = false
    }
  }, [id, versaoAuto])

  useEffect(() => {
    if (!verAuditoria || !id || auditoria) return
    listarAuditoria('fechamentos', id)
      .then(setAuditoria)
      .catch(() => setAuditoria([]))
  }, [verAuditoria, id, auditoria])

  async function baixarPdf() {
    if (!f) return
    setAviso(null)
    try {
      const pdf = await carregarPdf()
      // Recibo com as marmitas contadas no relatório do dia (fechamentos antigos: as daqui).
      pdf.gerarPdfFechamento(doDia?.marmitas.length ? { ...f, marmitas: doDia.marmitas } : f)
      setDica(DICA_PAPEL_80MM)
    } catch (e) {
      setAviso(mensagemErro(e, 'Não consegui gerar o PDF.'))
    }
  }

  if (erro) {
    return (
      <div className="max-w-2xl mx-auto p-4 space-y-3">
        <Link to="/historico" className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-gray-900 px-3 py-1.5 text-sm font-semibold text-gray-700 dark:text-gray-200 shadow-sm hover:bg-gray-50 dark:hover:bg-gray-800">
          ← Voltar ao histórico
        </Link>
        <CaixaErro>{erro}</CaixaErro>
      </div>
    )
  }
  if (!f) return <div className="max-w-2xl mx-auto p-4 text-sm text-gray-400 dark:text-gray-500">Carregando...</div>

  const totalSangrias = somarValores(f.sangrias.map((s) => s.valor))
  // Marmitas: contadas no relatório do dia (fechamentos antigos: contadas aqui).
  const marmitasDoDia = doDia?.marmitas.length ? doDia.marmitas : f.marmitas
  const vendasDia = totalVendasDoDia(f)
  return (
    <div className="max-w-2xl mx-auto p-4 space-y-3 pb-24">
      <Link to="/historico" className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-gray-900 px-3 py-1.5 text-sm font-semibold text-gray-700 dark:text-gray-200 shadow-sm hover:bg-gray-50 dark:hover:bg-gray-800">
        ← Voltar ao histórico
      </Link>

      {salvo && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-900/70 px-4 py-3 text-sm text-green-800 dark:text-green-300">
          <CheckCircle2 size={16} className="shrink-0" /> {salvo}
        </div>
      )}

      <header className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-gray-50">{formatarDataBr(f.data)}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {diaDaSemana(f.data).charAt(0).toUpperCase() + diaDaSemana(f.data).slice(1)}
            {f.turno === 'manha' && (
              <span className="ml-2 align-middle">
                <SeloManha />
              </span>
            )}
          </p>
          {f.responsavel && (
            <p className="text-sm text-gray-700 dark:text-gray-200">
              Quem fechou: <strong>{f.responsavel}</strong>
            </p>
          )}
        </div>
      </header>

      {/* Resultado do dia */}
      <section className={`rounded-2xl border-2 p-4 space-y-3 ${STATUS_COLOR[f.resultado.status]}`}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-base font-extrabold tracking-wide">{STATUS_LABEL[f.resultado.status]}</span>
          {f.resultado.status !== 'fechou' && (
            <span className="text-xl font-extrabold tabular-nums">{formatarMoeda(Math.abs(f.resultado.diferencaFinal))}</span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-white/70 dark:bg-gray-900/60 px-3 py-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Caixa</p>
            <p className="font-bold tabular-nums text-gray-900 dark:text-gray-50">{formatarMoeda(f.resultado.totalCaixa)}</p>
          </div>
          <div className="rounded-xl bg-white/70 dark:bg-gray-900/60 px-3 py-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Sistema</p>
            <p className="font-bold tabular-nums text-gray-900 dark:text-gray-50">{formatarMoeda(f.resultado.totalSistema)}</p>
          </div>
        </div>
      </section>

      {vendasDia !== null && (
        <Bloco icone={TrendingUp} titulo="Total de vendas do dia">
          <Linha label="Total de vendas (LC)" valor={f.totalVendasLC} />
          <Linha label="+ Brendi (com o dinheiro)" valor={vendasDoBrendi(f.brendi)} />
          <Linha label="= Total de vendas do dia" valor={vendasDia} destaque />
        </Bloco>
      )}

      {/* Ações */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={baixarPdf}
          className="flex flex-col items-center gap-1 rounded-xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 py-2.5 text-xs font-semibold text-white"
        >
          <FileDown size={18} /> PDF (impressão)
        </button>
        <Link
          to={`/fechamento/${f.id}/editar`}
          className="flex flex-col items-center gap-1 rounded-xl bg-white dark:bg-gray-900 shadow-sm py-2.5 text-xs font-semibold text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-800"
        >
          <Pencil size={18} /> Editar
        </Link>
        <Link
          to={relatorioId ? `/relatorios/${relatorioId}` : `/relatorios/novo?data=${f.data}${parametroTurno(f.turno)}`}
          className="flex flex-col items-center gap-1 rounded-xl bg-white dark:bg-gray-900 shadow-sm py-2.5 text-xs font-semibold text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-800"
        >
          <FileText size={18} /> {relatorioId ? `Relatório ${DO_TURNO[f.turno]}` : 'Criar relatório'}
        </Link>
      </div>
      {dica && (
        <p role="status" className="rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/70 px-3.5 py-2.5 text-xs text-blue-900 dark:text-blue-200">
          {dica}
        </p>
      )}
      {aviso && <CaixaErro>{aviso}</CaixaErro>}

      <section className="cartao p-4 space-y-3">
        <TituloBloco icone={PieChart} titulo="Formas de pagamento" />
        <BarrasHorizontais itens={formasDePagamento([f])} porcentagem total rotuloTotal="Total do caixa" descricao="Total do caixa por forma de pagamento" />
        {notaDinheiroGaveta([f]) && <p className="text-[11px] text-gray-500 dark:text-gray-400">{notaDinheiroGaveta([f])}</p>}
      </section>

      <Bloco icone={Store} titulo="Caixa LC">
        <Linha label="Dinheiro abertura" valor={f.lc.dinheiroAbertura} nota="não entra no total" />
        {f.suprimento > 0 && (
          <>
            <Linha label="Suprimento" valor={f.suprimento} nota="não entra no total" />
            {f.suprimentoObs && <p className="text-xs text-gray-500 dark:text-gray-400 -mt-0.5 pb-1">{f.suprimentoObs}</p>}
          </>
        )}
        <Linha label="Dinheiro fechamento" valor={f.lc.dinheiroFechamento} />
        <Linha label="PIX" valor={f.lc.pix} />
        <Linha label="Débito" valor={f.lc.debito} />
        <Linha label="Crédito" valor={f.lc.credito} />
        <Linha label="Consumo loja" valor={f.lc.consumoLoja} />
        <Linha label="A prazo" valor={f.lc.aPrazo} />
        <Linha label="Ticket" valor={f.lc.ticket} />
        <Linha label="Total LC" valor={f.resultado.totalLC} destaque />
      </Bloco>

      {doDia && (doDia.sangrias.length > 0 || doDia.vales.length > 0) && (
        <SangriasDoDia sangrias={doDia.sangrias} vales={doDia.vales} relatorioId={relatorioId ?? null} />
      )}

      {f.sangrias.length > 0 && (
        <Bloco icone={Banknote} titulo={`Sangrias lançadas no fechamento (antigas) · ${formatarMoeda(totalSangrias)}`}>
          {f.sangrias.map((s, i) => (
            <div key={s.id ?? i} className="flex justify-between gap-3 text-sm py-1">
              <span className="text-gray-600 dark:text-gray-300">{s.motivo || '—'}</span>
              <span className="tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(s.valor)}</span>
            </div>
          ))}
        </Bloco>
      )}

      <Bloco icone={Smartphone} titulo="Brendi">
        <Linha label="PIX" valor={f.brendi.pix} />
        <Linha label="Débito" valor={f.brendi.debito} />
        <Linha label="Crédito" valor={f.brendi.credito} />
        <Linha label="Crédito Online" valor={f.brendi.creditoOnline} />
        <Linha label="Dinheiro" valor={f.brendi.dinheiro} nota="fora do Total Brendi" />
        <Linha label="Total Brendi" valor={f.resultado.totalBrendi} destaque />
        {f.brendiObs && (
          <div className="pt-2 text-sm">
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Observação do Brendi</p>
            <p className="text-gray-800 dark:text-gray-200 whitespace-pre-wrap">{f.brendiObs}</p>
          </div>
        )}
      </Bloco>

      <Bloco icone={Scale} titulo="Conferência">
        <Linha label="Total Caixa (LC + Brendi)" valor={f.resultado.totalCaixa} destaque />
        <Linha label="Total LC Sistema" valor={f.totalLCSistema} />
        <Linha label="Total Sistema" valor={f.resultado.totalSistema} destaque />
        {f.ajuste.tipo && <Linha label="Diferença antes do ajuste" valor={f.resultado.diferencaOriginal} />}
        {f.ajuste.tipo && (
          <Linha
            label={`Ajuste (${f.ajuste.tipo === 'adicionar' ? 'adicionado' : 'removido'})`}
            valor={f.resultado.ajusteAplicado}
          />
        )}
        <Linha label="Diferença final" valor={f.resultado.diferencaFinal} destaque />
        {f.observacoes && (
          <div className="pt-2 text-sm">
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Observações</p>
            <p className="text-gray-800 dark:text-gray-200 whitespace-pre-wrap">{f.observacoes}</p>
          </div>
        )}
      </Bloco>

      {prints.length > 0 && (
        <Bloco icone={ImageIcon} titulo="Prints">
          <MiniaturasPrints prints={prints} />
        </Bloco>
      )}

      {/* Marmitas: só nos dias antigos da manhã. */}
      {marmitasDoDia.length > 0 && (
        <Bloco icone={UtensilsCrossed} titulo={`Marmitas vendidas · ${totalMarmitas(marmitasDoDia)}`}>
          {[...marmitasDoDia]
            .sort((a, b) => b.quantidade - a.quantidade)
            .map((m) => (
              <div key={m.prato} className="flex justify-between text-sm py-1">
                <span className="text-gray-600 dark:text-gray-300">{m.prato}</span>
                <span className="tabular-nums text-gray-900 dark:text-gray-100">{m.quantidade}</span>
              </div>
            ))}
        </Bloco>
      )}

      {/* Histórico de alterações (a auditoria é só do dono) */}
      {papel !== 'noite' && (
        <section className="cartao overflow-hidden">
          <button
            type="button"
            onClick={() => setVerAuditoria((v) => !v)}
            aria-expanded={verAuditoria}
            className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-gray-600 dark:text-gray-300"
          >
            <span className="flex items-center gap-1.5">
              <History size={15} /> Histórico de alterações
            </span>
            <ChevronDown size={16} className={`transition-transform ${verAuditoria ? 'rotate-180' : ''}`} />
          </button>
          {verAuditoria && (
            <div className="px-4 pb-3 border-t border-gray-100 dark:border-gray-800 pt-2 space-y-2 text-xs">
              <p className="text-gray-400">Salvo pela primeira vez em {formatarDataHora(f.createdAt)}.</p>
              {!auditoria && <p className="text-gray-400">Carregando...</p>}
              {auditoria?.length === 0 && <p className="text-gray-400">Nenhuma alteração registrada.</p>}
              {auditoria?.map((r) => {
                const mudancas = mudancasFechamento(r)
                return (
                  <div key={r.id}>
                    <p className="text-gray-700 dark:text-gray-300">
                      <span className="font-semibold">{ROTULO_OPERACAO_AUDITORIA[r.operacao]}</span>
                      <span className="text-gray-400"> · {formatarDataHora(r.registradoEm)}</span>
                      {r.usuario && <span className="text-gray-400"> · {r.usuario}</span>}
                    </p>
                    {mudancas.map((m) => (
                      <p key={m} className="text-gray-500 dark:text-gray-400 pl-2">
                        {m}
                      </p>
                    ))}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {papel !== 'noite' && (
        <div className="pt-2 flex">
          <BotaoExcluir
            rotulo="Excluir fechamento"
            descricao={`Excluir o fechamento de ${formatarDataBr(f.data)}? Ele some do histórico e dos relatórios, e os prints são apagados (fica só uma cópia dos valores na auditoria).`}
            onExcluir={async () => {
              try {
                await excluirFechamento(f.id)
              } catch (e) {
                throw new Error(mensagemErro(e, 'Não foi possível excluir.'))
              }
              navigate('/historico', { replace: true })
            }}
          />
        </div>
      )}
    </div>
  )
}

/** Sangrias do relatório do dia por tipo, vales do dia e o PIX do patrão à parte. */
function SangriasDoDia({ sangrias, vales, relatorioId }: { sangrias: Sangria[]; vales: Vale[]; relatorioId: string | null }) {
  const r = resumoSangrias(sangrias, vales)
  const grupos: { titulo: string; itens: { texto: string; valor: number }[] }[] = [
    { titulo: 'Compras ($)', itens: r.compras.map((s) => ({ texto: s.motivo || '—', valor: s.valor })) },
    { titulo: 'Pagamentos', itens: r.pagamentos.map((s) => ({ texto: s.motivo || '—', valor: s.valor })) },
    { titulo: 'Vales', itens: vales.map((v) => ({ texto: v.funcionario + (v.observacao ? ` (${v.observacao})` : ''), valor: v.valor })) },
  ].filter((g) => g.itens.length > 0)
  return (
    <section className="cartao p-4 space-y-2" aria-label="Sangrias e vales do dia">
      <div className="flex items-center justify-between gap-2">
        <TituloBloco icone={Banknote} titulo="Sangrias e vales do dia" />
        {relatorioId && (
          <Link to={`/relatorios/${relatorioId}`} className="shrink-0 text-xs font-semibold text-marca-800 dark:text-marca-300 hover:underline">
            ver no relatório
          </Link>
        )}
      </div>
      {grupos.map((g) => (
        <div key={g.titulo}>
          <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 pt-1">{g.titulo}</p>
          {g.itens.map((i, idx) => (
            <div key={idx} className="flex justify-between gap-3 text-sm py-0.5">
              <span className="text-gray-700 dark:text-gray-200">{i.texto}</span>
              <span className="tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(i.valor)}</span>
            </div>
          ))}
        </div>
      ))}
      {grupos.length > 0 && (
        <div className="flex justify-between gap-3 text-sm pt-2 border-t border-gray-100 dark:border-gray-800">
          <span className="font-semibold text-gray-700 dark:text-gray-300">Total retirado do caixa</span>
          <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(r.totalSangrias)}</span>
        </div>
      )}
      {r.pix.length > 0 && (
        <div className="rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/70 px-3 py-2 text-sm text-blue-900 dark:text-blue-200 space-y-0.5">
          <p className="text-[11px] font-semibold">Compras no PIX do patrão (fora do total)</p>
          {r.pix.map((s, idx) => (
            <div key={idx} className="flex justify-between gap-3">
              <span>{s.motivo || '—'}</span>
              <span className="tabular-nums">{formatarMoeda(s.valor)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function TituloBloco({ icone, titulo }: { icone: LucideIcon; titulo: string }) {
  return (
    <h2 className="flex items-center gap-2.5 text-[15px] font-bold text-gray-900 dark:text-gray-100">
      <IconeBloco icone={icone} tom="neutro" />
      {titulo}
    </h2>
  )
}

function Bloco({ icone, titulo, children }: { icone: LucideIcon; titulo: string; children: React.ReactNode }) {
  return (
    <section className="cartao p-4 space-y-0.5">
      <div className="mb-2">
        <TituloBloco icone={icone} titulo={titulo} />
      </div>
      {children}
    </section>
  )
}

function Linha({ label, valor, destaque, nota }: { label: string; valor: number; destaque?: boolean; nota?: string }) {
  return (
    <div className={`flex justify-between gap-3 text-sm py-1 ${destaque ? 'border-t border-gray-100 dark:border-gray-800 mt-1 pt-2' : ''}`}>
      <span className={destaque ? 'font-semibold text-gray-800 dark:text-gray-100' : 'text-gray-600 dark:text-gray-300'}>
        {label}
        {nota && <span className="text-[11px] text-gray-500 dark:text-gray-400"> ({nota})</span>}
      </span>
      <span
        className={`tabular-nums ${
          destaque
            ? 'font-bold text-gray-900 dark:text-gray-50'
            : valor === 0
              ? 'text-gray-400 dark:text-gray-500' // zerado: mais apagado, pra os valores de verdade se destacarem
              : 'font-medium text-gray-900 dark:text-gray-100'
        }`}
      >
        {formatarMoeda(valor)}
      </span>
    </div>
  )
}
