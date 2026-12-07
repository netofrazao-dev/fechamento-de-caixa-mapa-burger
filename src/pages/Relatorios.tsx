import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileText, PencilLine, Plus } from 'lucide-react'
import { listarRelatorios } from '../lib/relatorioService'
import { mensagemErro } from '../lib/erros'
import { mesValido, nomeMes, rotuloMes, somarValores } from '../lib/vales'
import { formatarMoeda } from '../lib/calculations'
import { diaDaSemana, formatarDataBr, limitesDoMes, mesLocal } from '../lib/datas'
import { CaixaErro } from '../components/Avisos'
import type { RelatorioDiario, Vale } from '../types/fechamento'
import { listarValesDoMes } from '../lib/valeService'
import { resumoSangrias } from '../lib/sangrias'
import { formatarHoraRascunho } from '../lib/draft'
import { useAtualizacaoAutomatica, veioDaAtualizacao } from '../lib/useAtualizarAoVoltar'
import {
  descartarRascunho,
  listarRascunhosAbertos,
  rascunhosDoAparelho,
  type RascunhoAberto,
} from '../lib/rascunhosAbertos'
import { SeletorMes, SeloNoite } from '../components/ui'
import { useAuth } from '../lib/auth'

export default function Relatorios() {
  const { papel } = useAuth()
  const [params, setParams] = useSearchParams()
  const mesUrl = params.get('mes')
  const mes = mesUrl && mesValido(mesUrl) ? mesUrl : mesLocal()

  const [dados, setDados] = useState<{ mes: string; lista: RelatorioDiario[]; vales: Vale[] } | null>(null)
  const [erro, setErro] = useState<{ mes: string; mensagem: string } | null>(null)
  // Muda quando a pessoa toca em "Tentar de novo" (busca outra vez).
  const [tentativa, setTentativa] = useState(0)
  // Relatórios começados e ainda não salvos (deste aparelho e de outros).
  const [rascunhos, setRascunhos] = useState<RascunhoAberto[]>(() => rascunhosDoAparelho())
  const [descartando, setDescartando] = useState<string | null>(null)
  // Atualiza sozinha ao voltar para a tela (o que foi feito no outro aparelho aparece).
  const versaoAuto = useAtualizacaoAutomatica(120_000)
  const vistaAuto = useRef(versaoAuto)

  useEffect(() => {
    const { inicio, fim } = limitesDoMes(mes)
    let ativo = true
    // Atualização automática que falhar não mexe na tela.
    const automatica = veioDaAtualizacao(vistaAuto, versaoAuto)
    Promise.all([
      listarRelatorios({ dataInicio: inicio, dataFim: fim }),
      // Vales do mês (para mostrar os de cada dia); se falhar, a lista continua.
      automatica ? listarValesDoMes(mes) : listarValesDoMes(mes).catch(() => [] as Vale[]),
    ])
      .then(([lista, vales]) => ativo && setDados({ mes, lista, vales }))
      .catch((e) => ativo && !automatica && setErro({ mes, mensagem: mensagemErro(e, 'Erro ao carregar os relatórios.') }))
    return () => {
      ativo = false
    }
  }, [mes, tentativa, versaoAuto])

  useEffect(() => {
    let ativo = true
    listarRascunhosAbertos().then((l) => ativo && setRascunhos(l))
    return () => {
      ativo = false
    }
  }, [tentativa, versaoAuto])

  const relatorios = dados?.mes === mes ? dados.lista : null
  // Vales por dia e turno (o vale da noite é sangria do relatório da noite).
  const chaveDia = (data: string, turno?: string) => `${data}|${turno === 'noite' ? 'noite' : 'manha'}`
  const valesPorDia = useMemo(() => {
    const m = new Map<string, Vale[]>()
    for (const v of dados?.mes === mes ? dados.vales : []) {
      const k = `${v.data}|${v.turno === 'noite' ? 'noite' : 'manha'}`
      if (!v.excluidoEm) m.set(k, [...(m.get(k) ?? []), v])
    }
    return m
  }, [dados, mes])
  const datasSalvas = new Set((relatorios ?? []).map((r) => chaveDia(r.data, r.turno)))
  // Relatórios novos em andamento (some quando o dia e turno já tem relatório salvo).
  const emAndamento = rascunhos.filter((r) => r.tipo === 'relatorio' && !r.edicao && !datasSalvas.has(chaveDia(r.data, r.turno)))
  const comAlteracoes = new Set(rascunhos.filter((r) => r.tipo === 'relatorio' && r.edicao).map((r) => r.registroId))

  async function descartar(r: RascunhoAberto) {
    await descartarRascunho(r.chave)
    setDescartando(null)
    setRascunhos((l) => l.filter((x) => x.chave !== r.chave))
  }
  const erroAtual = erro?.mes === mes ? erro.mensagem : null
  const nome = nomeMes(mes)

  function trocarMes(novo: string) {
    if (mesValido(novo)) setParams({ mes: novo }, { replace: true })
  }

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-3 pb-24">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-gray-50">
            {papel === 'noite' ? 'Relatórios da noite' : 'Relatórios diários'}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {papel === 'noite' ? 'Um por noite: consumo, estoque, prints e mais.' : 'Um por dia e turno: consumo, estoque, prints e mais.'}
          </p>
        </div>
        <Link
          to="/relatorios/novo"
          className="flex items-center gap-1.5 rounded-xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 px-3.5 py-2 text-sm font-semibold text-white"
        >
          <Plus size={16} /> Novo
        </Link>
      </header>

      <SeletorMes mes={mes} nome={nome} onTrocar={trocarMes} />

      {emAndamento.map((r) => (
        <section
          key={r.chave}
          className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2"
          aria-label={`Relatório${r.turno === 'noite' ? ' da noite' : ''} de ${formatarDataBr(r.data)} em andamento`}
        >
          <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-900 dark:text-amber-200">
            <PencilLine size={15} /> Relatório{r.turno === 'noite' ? ' da noite' : ''} de {formatarDataBr(r.data)} em andamento
          </p>
          <p className="text-xs text-amber-800 dark:text-amber-300">
            Começado e ainda não salvo (rascunho salvo {formatarHoraRascunho(r.salvoEm)}).
          </p>
          <div className="flex gap-2">
            <Link to={r.link} className="rounded-lg bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 px-3.5 py-2 text-sm font-semibold text-white">
              Continuar
            </Link>
            {descartando === r.chave ? (
              <button
                type="button"
                onClick={() => descartar(r)}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-sm font-semibold text-white"
              >
                Sim, descartar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setDescartando(r.chave)}
                className="rounded-lg bg-white/80 dark:bg-gray-900/60 px-3.5 py-2 text-sm font-semibold text-amber-900 dark:text-amber-200"
              >
                Descartar
              </button>
            )}
          </div>
        </section>
      ))}

      {erroAtual && (
        <CaixaErro
          onTentarDeNovo={() => {
            setErro(null)
            setTentativa((t) => t + 1)
          }}
        >
          {erroAtual}
        </CaixaErro>
      )}
      {!relatorios && !erroAtual && <p className="text-sm text-gray-400 dark:text-gray-500">Carregando...</p>}
      {relatorios?.length === 0 && (
        <div className="rounded-2xl bg-white dark:bg-gray-900 shadow-sm p-8 text-center space-y-2">
          <FileText className="mx-auto text-gray-300 dark:text-gray-600" size={28} />
          <p className="text-sm text-gray-400 dark:text-gray-500">Nenhum relatório em {rotuloMes(mes)}.</p>
        </div>
      )}

      <div className="space-y-2">
        {relatorios?.map((r) => {
          const consumo = somarValores(
            [...r.consumoLojaMensal, ...r.consumoLojaMotoboys, ...r.cortesiaClientes].map((c) => c.valor),
          )
          const sg = resumoSangrias(r.sangrias, valesPorDia.get(chaveDia(r.data, r.turno)) ?? [])
          const retiradas = [
            sg.totalCompras + sg.totalPagamentos > 0 ? `sangrias ${formatarMoeda(somarValores([sg.totalCompras, sg.totalPagamentos]))}` : '',
            sg.totalVales > 0 ? `vales ${formatarMoeda(sg.totalVales)}` : '',
            sg.totalPix > 0 ? `PIX ${formatarMoeda(sg.totalPix)}` : '',
          ].filter(Boolean)
          return (
            <Link
              key={r.id}
              to={`/relatorios/${r.id}`}
              className="block rounded-2xl bg-white dark:bg-gray-900 shadow-sm p-4 hover:shadow transition"
            >
              <p className="font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-1.5 flex-wrap">
                {formatarDataBr(r.data)} <span className="text-xs font-normal text-gray-400">{diaDaSemana(r.data)}</span>
                {r.turno === 'noite' && <SeloNoite />}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                {[
                  r.turno === 'noite' ? '' : `${r.quantidadeVendida} vendidas`,
                  r.turno === 'noite' ? '' : `${r.funcionariosQueComeram.length} funcionário(s) comeram`,
                  consumo > 0 ? `consumo/cortesia ${formatarMoeda(consumo)}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Sem consumo nem cortesia'}
              </p>
              {retiradas.length > 0 && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Retiradas: {retiradas.join(' · ')}</p>
              )}
              {comAlteracoes.has(r.id) && (
                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:text-amber-200">
                  <PencilLine size={12} /> Alterações não salvas
                </p>
              )}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
