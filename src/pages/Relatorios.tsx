import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight, FileText, PencilLine } from 'lucide-react'
import { CaixaErro } from '../components/Avisos'
import { Folhinha } from '../components/LinhaNoite'
import { Abas, CabecalhoPagina, Carregando, Pagina, SeletorMes, SeloManha, Vazio } from '../components/ui'
import { formatarMoeda } from '../lib/calculations'
import { formatarDataBr, limitesDoMes } from '../lib/datas'
import { formatarHoraRascunho } from '../lib/draft'
import { ABAS_HISTORICO } from '../lib/navegacao'
import { descartarRascunho, type RascunhoAberto } from '../lib/rascunhosAbertos'
import { listarRelatorios } from '../lib/relatorioService'
import { resumoSangrias } from '../lib/sangrias'
import { plural } from '../lib/texto'
import { DO_TURNO, mesDaLoja } from '../lib/turno'
import { useDados } from '../lib/useDados'
import { useRascunhosAbertos } from '../lib/useRascunhosAbertos'
import { listarValesDoMes } from '../lib/valeService'
import { mesValido, nomeMes, somarMeses, somarValores } from '../lib/vales'
import type { RelatorioDiario, Vale } from '../types/fechamento'

/** Vales e relatórios são por dia e turno (o vale da noite é sangria do relatório da noite). */
const noite = (x: { data: string; turno?: string }) => `${x.data}|${x.turno === 'noite' ? 'noite' : 'manha'}`

/** Os relatórios de um mês, com o que saiu do caixa em cada noite. */
export default function Relatorios() {
  const [params, setParams] = useSearchParams()
  const mesUrl = params.get('mes')
  const mes = mesUrl && mesValido(mesUrl) ? mesUrl : mesDaLoja()
  const mesAntes = somarMeses(mes, -1)
  const { rascunhos, tirar } = useRascunhosAbertos()
  const { dados, erro, carregando, recarregar } = useDados(
    `relatorios|${mes}`,
    async (automatica) => {
      const { inicio, fim } = limitesDoMes(mes)
      const vales = listarValesDoMes(mes)
      const [lista, valesDoMes] = await Promise.all([
        listarRelatorios({ dataInicio: inicio, dataFim: fim }),
        // Os vales aparecem no resumo de cada dia; se falhar, a lista continua.
        automatica ? vales : vales.catch(() => [] as Vale[]),
      ])
      return { lista, vales: valesDoMes.filter((v) => !v.excluidoEm) }
    },
    { erro: 'Não consegui carregar os relatórios.', intervaloMs: 120_000 },
  )

  const salvos = new Set((dados?.lista ?? []).map(noite))
  // Relatórios novos em andamento (somem quando o dia e turno já tem relatório salvo).
  const comecados = rascunhos.filter((r) => r.tipo === 'relatorio' && !r.edicao && !salvos.has(noite(r)))
  const mudados = new Set(rascunhos.filter((r) => r.tipo === 'relatorio' && r.edicao).map((r) => r.registroId))

  return (
    <Pagina>
      <CabecalhoPagina titulo="Relatórios" subtitulo="Consumo, sangrias, vales e estoque de cada noite." />
      <Abas soCelular rotulo="Noites ou relatórios" abas={ABAS_HISTORICO} atual="/relatorios" />
      <SeletorMes mes={mes} nome={nomeMes(mes)} onTrocar={(novo) => mesValido(novo) && setParams({ mes: novo }, { replace: true })} />

      {comecados.map((r) => (
        <Comecado key={r.chave} rascunho={r} onDescartado={() => tirar(r.chave)} />
      ))}

      {erro && <CaixaErro onTentarDeNovo={recarregar}>{erro}</CaixaErro>}
      {carregando && <Carregando linhas={6} />}
      {dados?.lista.length === 0 && (
        <Vazio
          icone={FileText}
          titulo={`Nenhum relatório em ${nomeMes(mes)}`}
          acao={
            <button type="button" onClick={() => setParams({ mes: mesAntes }, { replace: true })} className="botao-secundario px-5 py-3 text-sm">
              Ver {nomeMes(mesAntes).split(' de ')[0]}
            </button>
          }
        >
          O relatório é feito junto com o fechamento, na tela “Fechar o caixa”.
        </Vazio>
      )}
      {dados && dados.lista.length > 0 && (
        <ul className="cartao divide-y divide-gray-100 overflow-hidden dark:divide-gray-800">
          {dados.lista.map((r) => (
            <li key={r.id}>
              <Linha relatorio={r} vales={dados.vales.filter((v) => noite(v) === noite(r))} mudado={mudados.has(r.id)} />
            </li>
          ))}
        </ul>
      )}
    </Pagina>
  )
}

function Linha({ relatorio: r, vales, mudado }: { relatorio: RelatorioDiario; vales: Vale[]; mudado: boolean }) {
  const consumo = somarValores([...r.consumoLojaMensal, ...r.consumoLojaMotoboys, ...r.cortesiaClientes].map((c) => c.valor))
  const saiu = resumoSangrias(r.sangrias, vales)
  const valores: [string, number][] = [
    ['sangrias', somarValores([saiu.totalCompras, saiu.totalPagamentos])],
    ['vales', saiu.totalVales],
    ['PIX', saiu.totalPix],
    ['consumo', consumo],
  ]
  // Só os dias antigos da manhã tinham marmitas e quem comeu.
  const comeram = r.funcionariosQueComeram.length
  const daManha = r.turno === 'manha' ? [plural(r.quantidadeVendida, 'marmita'), comeram > 0 ? plural(comeram, 'funcionário comeu', 'funcionários comeram') : ''].filter(Boolean) : []
  const texto = [...daManha, ...valores.filter(([, v]) => v > 0).map(([nome, v]) => `${nome} ${formatarMoeda(v)}`)].join(' · ')
  return (
    <Link to={`/relatorios/${r.id}`} className="linha-toque flex items-center gap-3 px-4 py-2.5">
      <Folhinha data={r.data} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
          {r.responsavel || 'Relatório'}
          {r.turno === 'manha' && <SeloManha />}
        </span>
        <span className="block text-xs text-gray-600 first-letter:uppercase dark:text-gray-300">{texto || 'Sem consumo nem retiradas'}</span>
        {mudado && (
          <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <PencilLine size={12} aria-hidden /> Alterações não salvas
          </span>
        )}
      </span>
      <ChevronRight size={17} className="shrink-0 text-gray-400" aria-hidden />
    </Link>
  )
}

/** Relatório preenchido e ainda não salvo: continuar ou jogar fora. */
function Comecado({ rascunho: r, onDescartado }: { rascunho: RascunhoAberto; onDescartado: () => void }) {
  const [perguntando, setPerguntando] = useState(false)
  const nome = `Relatório ${DO_TURNO[r.turno ?? 'manha']} de ${formatarDataBr(r.data)}`
  return (
    <section
      aria-label={`${nome} em andamento`}
      className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
    >
      <div>
        <h2 className="flex items-center gap-1.5 text-sm font-bold">
          <PencilLine size={16} className="shrink-0" aria-hidden /> {nome} em andamento
        </h2>
        <p className="mt-0.5 text-xs">
          {perguntando ? 'Descartar apaga o que foi preenchido, aqui e no outro aparelho.' : `Preenchido e ainda não salvo (guardado ${formatarHoraRascunho(r.salvoEm)}).`}
        </p>
      </div>
      <div className="flex gap-2">
        {perguntando ? (
          <>
            <button type="button" onClick={() => void descartarRascunho(r.chave).then(onDescartado)} className="botao-perigo min-h-10 px-4 text-sm">
              Sim, descartar
            </button>
            <button type="button" onClick={() => setPerguntando(false)} className="botao-secundario min-h-10 px-4 text-sm">
              Não
            </button>
          </>
        ) : (
          <>
            <Link to={r.link} className="botao-primario inline-flex min-h-10 items-center px-4 text-sm">
              Continuar
            </Link>
            <button type="button" onClick={() => setPerguntando(true)} className="botao-secundario min-h-10 px-4 text-sm">
              Descartar
            </button>
          </>
        )}
      </div>
    </section>
  )
}
