import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, CheckCircle2, ChevronRight, CupSoda } from 'lucide-react'
import { formatarMoeda, totalVendasDoDia } from '../lib/calculations'
import { diaDaSemana, formatarDiaMes } from '../lib/datas'
import { formatarHoraRascunho } from '../lib/draft'
import { situacaoDoEnvio } from '../lib/envioNoite'
import { montarLinhasEstoque, progressoEstoque, type ProgressoEstoque } from '../lib/estoque'
import { linkDaNoite, linkDoEstoque } from '../lib/noite'
import { caixaDoRascunho, estoqueDoRascunho, type RascunhoAberto } from '../lib/rascunhosAbertos'
import { plural } from '../lib/texto'
import { noitePassouDaMeiaNoite } from '../lib/turno'
import { useEnvioNoite } from '../lib/useEnvioNoite'
import { useProdutosEstoque } from '../lib/useProdutosEstoque'
import type { Fechamento, RelatorioDiario } from '../types/fechamento'
import { SeloResultado } from './ui'

interface Props {
  /** Dia do cartão (a noite em andamento). */
  dia: string
  fechamento?: Fechamento
  relatorio?: RelatorioDiario
  /** Rascunhos abertos (deste aparelho e da nuvem): mostram o que está em andamento. */
  rascunhos: RascunhoAberto[]
  carregando: boolean
  falhou: boolean
  /** O dono abre o que está salvo (com excluir e histórico); quem está no caixa continua na tela da noite. */
  dono?: boolean
}

type Tom = 'feito' | 'andamento' | 'falta'

/**
 * A noite de hoje num cartão só: os mesmos três passos da tela de fechar (fechamento, relatório e
 * enviar), como está cada um e um botão para o que falta fazer.
 */
export default function CartaoNoite({ dia, fechamento, relatorio, rascunhos, carregando, falhou, dono = false }: Props) {
  const { envio, conferido } = useEnvioNoite(dia)
  const daNoite = (r: RascunhoAberto) => r.turno === 'noite'
  const comecado = (tipo: RascunhoAberto['tipo']) => rascunhos.find((r) => r.tipo === tipo && !r.edicao && r.data === dia && daNoite(r))
  const mudado = (tipo: RascunhoAberto['tipo'], id: string) => rascunhos.find((r) => r.tipo === tipo && r.edicao && r.registroId === id)
  const caixaComecado = fechamento ? undefined : comecado('fechamento')
  const relatorioComecado = relatorio ? undefined : comecado('relatorio')
  const caixaMudou = Boolean(fechamento && mudado('fechamento', fechamento.id))
  const relatorioMudado = relatorio && mudado('relatorio', relatorio.id)
  const semSalvar = Boolean(caixaMudou || relatorioMudado || caixaComecado || relatorioComecado)

  const entregue = situacaoDoEnvio(envio, {
    fechamento: fechamento?.updatedAt ?? null,
    relatorio: relatorio?.updatedAt ?? null,
    vales: null,
    pendente: semSalvar,
  })
  // Ainda não sabe se a noite foi enviada em outro aparelho: não diz que falta.
  const buscandoEnvio = !envio && !conferido
  // Sem os dados do banco não dá para saber se mudou: mostra só que foi enviado.
  const enviado = Boolean(envio) && (entregue === 'enviado' || carregando || falhou)
  const comecouCaixa = Boolean(fechamento || caixaComecado)
  const comecouRelatorio = Boolean(relatorio || relatorioComecado)

  // A contagem mais recente: a que ainda não foi salva (deste aparelho ou do outro) ou a do relatório salvo.
  const { nomes: produtos } = useProdutosEstoque()
  const rascunhoRelatorio = relatorioComecado ?? relatorioMudado
  const estoque = rascunhoRelatorio ? estoqueDoRascunho(rascunhoRelatorio.dados) : (relatorio?.estoqueQuente.itens ?? [])
  const contagem = produtos && progressoEstoque(montarLinhasEstoque(estoque, produtos))

  const naoSabe = carregando ? 'Carregando...' : falhou ? 'Não consegui conferir agora' : 'Falta preencher'
  const vendas = fechamento ? totalVendasDoDia(fechamento) : null
  const caixa: PassoDaNoite = fechamento
    ? {
        tom: caixaMudou ? 'andamento' : 'feito',
        titulo: 'Fechamento',
        texto: [
          vendas !== null ? `Vendas da noite ${formatarMoeda(vendas)}` : `Total do caixa ${formatarMoeda(fechamento.resultado.totalCaixa)}`,
          fechamento.responsavel && `por ${fechamento.responsavel}`,
        ],
        alerta: caixaMudou ? 'Tem alterações não salvas' : undefined,
        selo: <SeloResultado status={fechamento.resultado.status} diferenca={fechamento.resultado.diferencaFinal} />,
        para: dono ? `/fechamento/${fechamento.id}` : linkDaNoite('fechamento', dia),
      }
    : caixaComecado
      ? {
          tom: 'andamento',
          titulo: 'Fechamento',
          texto: [`Preenchendo · caixa até agora ${formatarMoeda(caixaDoRascunho(caixaComecado.dados))}`, `guardado ${formatarHoraRascunho(caixaComecado.salvoEm)}`],
          para: caixaComecado.link,
        }
      : { tom: 'falta', titulo: 'Fechamento', texto: [naoSabe], para: linkDaNoite('fechamento', dia) }
  const papel: PassoDaNoite = relatorio
    ? {
        tom: relatorioMudado ? 'andamento' : 'feito',
        titulo: 'Relatório',
        texto: [relatorio.responsavel ? `Feito por ${relatorio.responsavel}` : 'Feito'],
        alerta: relatorioMudado ? 'Tem alterações não salvas' : undefined,
        para: dono ? `/relatorios/${relatorio.id}` : linkDaNoite('relatorio', dia),
      }
    : relatorioComecado
      ? { tom: 'andamento', titulo: 'Relatório', texto: ['Preenchendo', `guardado ${formatarHoraRascunho(relatorioComecado.salvoEm)}`], para: relatorioComecado.link }
      : { tom: 'falta', titulo: 'Relatório', texto: [naoSabe], para: linkDaNoite('relatorio', dia) }
  const envioPasso: PassoDaNoite = {
    tom: enviado ? 'feito' : envio ? 'andamento' : 'falta',
    titulo: 'Enviar',
    texto: envio
      ? [`${envio.como === 'baixado' ? 'PDF baixado' : 'PDF enviado'} ${formatarHoraRascunho(envio.em)}`, envio.por && `por ${envio.por}`]
      : [buscandoEnvio ? 'Carregando...' : comecouCaixa || comecouRelatorio ? 'Falta enviar' : 'Por último, com tudo preenchido'],
    alerta: envio && !enviado ? 'Mudou depois de enviar' : undefined,
    para: linkDaNoite('enviar', dia),
  }

  // Tudo é entregue junto, antes de quem fecha o caixa ir embora: diz o que ainda falta e leva até lá.
  const [recado, proximo] = oQueFalta({ enviado, mudou: Boolean(envio) && !enviado, comecouCaixa, comecouRelatorio, semSalvar })
  const conferindo = carregando || (buscandoEnvio && !falhou)

  return (
    <section aria-label="Noite de hoje" className="cartao overflow-hidden">
      <div className="px-4 pt-4 pb-3">
        <h2 className="titulo-bloco">
          {noitePassouDaMeiaNoite() ? `Noite de ${diaDaSemana(dia).replace('-feira', '')}, ${formatarDiaMes(dia)}` : 'Hoje à noite'}
        </h2>
        {conferindo ? (
          <span aria-hidden className="esqueleto surgir-depois mt-2 block h-5 w-3/4" />
        ) : (
          <p className="mt-1 flex items-start gap-2 text-[17px] leading-snug font-bold text-gray-900 dark:text-gray-50">
            {enviado && <CheckCircle2 size={21} className="mt-px shrink-0 text-green-700 dark:text-green-400" aria-hidden />}
            {falhou && !enviado ? 'Sem conferir agora, mas pode preencher.' : recado}
          </p>
        )}
      </div>
      <ol className="divide-y divide-gray-100 border-t border-gray-100 dark:divide-gray-800 dark:border-gray-800">
        {[caixa, papel, envioPasso].map((p, i) => (
          <Passo key={p.titulo} numero={i + 1} {...p} />
        ))}
      </ol>
      {!enviado && !conferindo && (
        <div className="p-4 pt-3">
          <Link to={linkDaNoite(proximo.aba, dia)} className="botao-primario flex w-full items-center justify-center gap-2 py-3.5 text-[15px]">
            {proximo.texto} <ArrowRight size={18} aria-hidden />
          </Link>
        </div>
      )}
      {contagem?.total !== 0 && <Estoque para={linkDoEstoque(dia)} contagem={carregando && !rascunhoRelatorio ? null : contagem} />}
    </section>
  )
}

function oQueFalta(s: { enviado: boolean; mudou: boolean; comecouCaixa: boolean; comecouRelatorio: boolean; semSalvar: boolean }) {
  const caixa = { aba: 'fechamento', texto: 'Fazer o fechamento da noite' } as const
  const relatorio = { aba: 'relatorio', texto: 'Fazer o relatório da noite' } as const
  const enviar = { aba: 'enviar', texto: 'Conferir e enviar' } as const
  if (s.enviado) return ['Noite completa: tudo salvo e enviado.', enviar] as const
  if (s.mudou) return ['Mudou depois de enviar: confira e envie de novo.', enviar] as const
  if (s.comecouCaixa && s.comecouRelatorio) {
    return [s.semSalvar ? 'Falta conferir, salvar e enviar.' : 'Fechamento e relatório salvos. Falta enviar o PDF.', enviar] as const
  }
  if (s.comecouCaixa) return ['Falta o relatório para entregar a noite.', relatorio] as const
  if (s.comecouRelatorio) return ['Falta o fechamento para entregar a noite.', caixa] as const
  return ['Para entregar antes de ir embora: fechamento, relatório e o envio do PDF.', caixa] as const
}

interface PassoDaNoite {
  titulo: string
  tom: Tom
  texto: (string | false)[]
  alerta?: string
  selo?: ReactNode
  para: string
}

function Passo({ numero, titulo, tom, texto, alerta, selo, para }: PassoDaNoite & { numero: number }) {
  return (
    <li>
      <Link to={para} className="linha-toque flex items-center gap-3 px-4 py-3">
        <span
          aria-hidden
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            tom === 'feito'
              ? 'bg-green-700 text-white dark:bg-green-600'
              : tom === 'andamento'
                ? 'bg-marca-100 text-marca-800 ring-2 ring-marca-500 dark:bg-marca-950 dark:text-marca-300'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
          }`}
        >
          {tom === 'feito' ? <Check size={17} strokeWidth={3.2} /> : numero}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold text-gray-900 dark:text-gray-100">{titulo}</span>
            {selo}
          </span>
          <span className="block text-xs text-gray-600 dark:text-gray-300">{texto.filter(Boolean).join(' · ')}</span>
          {alerta && <span className="block text-xs font-semibold text-amber-800 dark:text-amber-300">{alerta}</span>}
        </span>
        <ChevronRight size={18} className="shrink-0 text-gray-400" aria-hidden />
      </Link>
    </li>
  )
}

/** Contagem das bebidas: abre direto a tela feita para o celular na mão. */
function Estoque({ para, contagem }: { para: string; contagem: ProgressoEstoque | null }) {
  const pronta = contagem !== null && contagem.faltam.length === 0
  return (
    <Link to={para} className="linha-toque flex items-center gap-3 border-t border-gray-100 bg-gray-50/60 px-4 py-3 dark:border-gray-800 dark:bg-gray-800/30">
      <span
        aria-hidden
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          pronta ? 'bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300' : 'bg-marca-100 text-marca-800 dark:bg-marca-950/60 dark:text-marca-300'
        }`}
      >
        {pronta ? <Check size={17} strokeWidth={3} /> : <CupSoda size={17} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-gray-900 dark:text-gray-100">{pronta ? 'Estoque contado' : 'Contar o estoque'}</span>
        <span className="block text-xs text-gray-600 dark:text-gray-300">
          {!contagem
            ? 'Carregando...'
            : pronta
              ? `${plural(contagem.total, 'bebida')} · ${plural(contagem.unidades, 'unidade')}`
              : contagem.contados > 0
                ? `${contagem.contados} de ${contagem.total} contados`
                : 'Feito para o celular na mão. Aparece no PC na hora.'}
        </span>
        {contagem && contagem.contados > 0 && !pronta && (
          <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
            <span className="block h-full rounded-full bg-marca-600" style={{ width: `${(contagem.contados / contagem.total) * 100}%` }} />
          </span>
        )}
      </span>
      <ChevronRight size={18} className="shrink-0 text-gray-400" aria-hidden />
    </Link>
  )
}
