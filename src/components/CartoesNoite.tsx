import { Link } from 'react-router-dom'
import { CheckCircle2, ChevronRight, CupSoda, FileText, Moon, PencilLine, Send, type LucideIcon } from 'lucide-react'
import { formatarMoeda, STATUS_COLOR, STATUS_LABEL, totalVendasDoDia } from '../lib/calculations'
import { caixaDoRascunho, estoqueDoRascunho, type RascunhoAberto } from '../lib/rascunhosAbertos'
import { formatarHoraRascunho } from '../lib/draft'
import { situacaoDoEnvio } from '../lib/envioNoite'
import { montarLinhasEstoque, progressoEstoque, type ProgressoEstoque } from '../lib/estoque'
import { linkDaNoite, linkDoEstoque } from '../lib/noite'
import { useEnvioNoite } from '../lib/useEnvioNoite'
import { useProdutosEstoque } from '../lib/useProdutosEstoque'
import type { Fechamento, RelatorioDiario } from '../types/fechamento'

const caixa = 'rounded-2xl bg-white dark:bg-gray-900 shadow-sm'

interface Props {
  /** Dia dos cartões (a noite em andamento). */
  dia: string
  fechamento?: Fechamento
  relatorio?: RelatorioDiario
  /** Rascunhos abertos (deste aparelho e da nuvem): mostram "em andamento". */
  rascunhos: RascunhoAberto[]
  carregando: boolean
  falhou: boolean
  /** O dono abre o que está salvo (com excluir e histórico); quem está no caixa continua na tela da noite. */
  dono?: boolean
}

/** Situação da noite: fechamento, relatório e envio (feito, em andamento ou a fazer). */
export default function CartoesNoite({ dia, fechamento, relatorio, rascunhos, carregando, falhou, dono = false }: Props) {
  const { envio, conferido } = useEnvioNoite(dia)
  const daNoite = (r: RascunhoAberto) => r.turno === 'noite'
  const fechamentoEmAndamento = fechamento
    ? undefined
    : rascunhos.find((r) => r.tipo === 'fechamento' && !r.edicao && r.data === dia && daNoite(r))
  const relatorioEmAndamento = relatorio
    ? undefined
    : rascunhos.find((r) => r.tipo === 'relatorio' && !r.edicao && r.data === dia && daNoite(r))
  const fechamentoComAlteracoes = fechamento && rascunhos.some((r) => r.tipo === 'fechamento' && r.edicao && r.registroId === fechamento.id)
  const relatorioMudado = relatorio && rascunhos.find((r) => r.tipo === 'relatorio' && r.edicao && r.registroId === relatorio.id)
  const relatorioComAlteracoes = Boolean(relatorioMudado)
  const semSalvar = Boolean(fechamentoComAlteracoes || relatorioComAlteracoes || fechamentoEmAndamento || relatorioEmAndamento)
  const situacao = carregando ? 'Carregando...' : falhou ? 'Não consegui conferir agora' : 'Ainda não foi feito'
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
  const comecouCaixa = Boolean(fechamento || fechamentoEmAndamento)
  const comecouRelatorio = Boolean(relatorio || relatorioEmAndamento)
  const vendas = fechamento ? totalVendasDoDia(fechamento) : null
  // A contagem mais recente: a que ainda não foi salva (deste aparelho ou do outro) ou a do relatório salvo.
  const { nomes: produtos } = useProdutosEstoque()
  const rascunhoRelatorio = relatorioEmAndamento ?? relatorioMudado
  const estoque = rascunhoRelatorio ? estoqueDoRascunho(rascunhoRelatorio.dados) : (relatorio?.estoqueQuente.itens ?? [])
  const contagem = produtos && progressoEstoque(montarLinhasEstoque(estoque, produtos))
  // Tudo é entregue junto, antes de quem fecha o caixa ir embora: diz o que ainda falta.
  const entrega = enviado
    ? 'Noite completa: tudo salvo e enviado.'
    : envio
      ? 'Mudou depois de enviar: confira e envie de novo.'
      : semSalvar
        ? !comecouRelatorio
          ? 'Falta o relatório. Depois é só conferir e enviar.'
          : !comecouCaixa
            ? 'Falta o fechamento. Depois é só conferir e enviar.'
            : 'Falta conferir, salvar e enviar.'
        : fechamento && relatorio
          ? 'Fechamento e relatório salvos. Falta enviar o PDF.'
          : fechamento
            ? 'Falta o relatório para entregar a noite.'
            : relatorio
              ? 'Falta o fechamento para entregar a noite.'
              : 'Para entregar antes de ir embora: fechamento e relatório, na ordem que quiser, e o envio do PDF.'

  const textoEnvio = envio
    ? `${envio.como === 'baixado' ? 'PDF baixado' : 'PDF enviado'} ${formatarHoraRascunho(envio.em)}${envio.por ? ` · por ${envio.por}` : ''}`
    : buscandoEnvio
      ? 'Carregando...'
      : comecouCaixa || comecouRelatorio
        ? 'O resumo da noite, o que falta e o envio do PDF.'
        : 'Por último, com tudo preenchido.'

  return (
    <div className="space-y-2">
      {!carregando && !falhou && !buscandoEnvio && <p className="px-1 text-sm text-gray-600 dark:text-gray-300">{entrega}</p>}
      <div className="grid grid-cols-2 gap-2">
        {fechamento ? (
          <Link to={dono ? `/fechamento/${fechamento.id}` : linkDaNoite('fechamento', dia)} className={`${caixa} p-4 space-y-1.5`}>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-green-700 dark:text-green-400">
              <CheckCircle2 size={14} /> Fechamento feito
            </p>
            {vendas !== null ? (
              <div>
                <p className="text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(vendas)}</p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">vendas da noite</p>
              </div>
            ) : (
              <div>
                <p className="text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(fechamento.resultado.totalCaixa)}</p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">total do caixa</p>
              </div>
            )}
            <span className={`inline-block text-[10px] font-semibold rounded-full border px-2 py-0.5 ${STATUS_COLOR[fechamento.resultado.status]}`}>
              {STATUS_LABEL[fechamento.resultado.status]}
            </span>
            {fechamento.responsavel && <p className="text-[11px] text-gray-600 dark:text-gray-300">por {fechamento.responsavel}</p>}
            {fechamentoComAlteracoes && <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">Alterações não salvas</p>}
          </Link>
        ) : fechamentoEmAndamento ? (
          <Link
            to={fechamentoEmAndamento.link}
            className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-1.5"
          >
            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <PencilLine size={14} /> Fechamento em andamento
            </p>
            <p className="text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">{formatarMoeda(caixaDoRascunho(fechamentoEmAndamento.dados))}</p>
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              Caixa até agora · salvo {formatarHoraRascunho(fechamentoEmAndamento.salvoEm)}. Toque para continuar.
            </p>
          </Link>
        ) : (
          <CartaoAFazer to="/novo" icone={Moon} titulo="Fazer o fechamento da noite" situacao={situacao} proximo />
        )}

        {relatorio ? (
          <Link to={dono ? `/relatorios/${relatorio.id}` : linkDaNoite('relatorio', dia)} className={`${caixa} p-4 space-y-1.5`}>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-green-700 dark:text-green-400">
              <CheckCircle2 size={14} /> Relatório feito
            </p>
            <p className="font-semibold leading-tight text-gray-900 dark:text-gray-100">Relatório da noite</p>
            {relatorio.responsavel && <p className="text-[11px] text-gray-600 dark:text-gray-300">por {relatorio.responsavel}</p>}
            {relatorioComAlteracoes ? (
              <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">Alterações não salvas</p>
            ) : (
              <p className="text-[11px] text-gray-500 dark:text-gray-400">Toque para abrir</p>
            )}
          </Link>
        ) : relatorioEmAndamento ? (
          <Link
            to={relatorioEmAndamento.link}
            className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-1.5"
          >
            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <PencilLine size={14} /> Relatório em andamento
            </p>
            <p className="font-semibold leading-tight text-gray-800 dark:text-gray-200">Relatório da noite</p>
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              Salvo {formatarHoraRascunho(relatorioEmAndamento.salvoEm)}. Toque para continuar.
            </p>
          </Link>
        ) : (
          <CartaoAFazer to={linkDaNoite('relatorio', dia)} icone={FileText} titulo="Fazer o relatório da noite" situacao={situacao} proximo={comecouCaixa} />
        )}
      </div>
      {contagem?.total !== 0 && <CartaoEstoque to={linkDoEstoque(dia)} contagem={carregando && !rascunhoRelatorio ? null : contagem} />}
      <CartaoEnviar
        to={linkDaNoite('enviar', dia)}
        titulo={enviado ? 'Noite enviada' : envio ? 'Enviar de novo' : 'Conferir e enviar'}
        texto={textoEnvio}
        tom={enviado ? 'feito' : envio || (comecouCaixa && comecouRelatorio && !buscandoEnvio) ? 'proximo' : 'depois'}
      />
    </div>
  )
}

/** Contagem das bebidas: abre direto a tela feita para o celular na mão. */
function CartaoEstoque({ to, contagem }: { to: string; contagem: ProgressoEstoque | null }) {
  const pronta = contagem !== null && contagem.faltam.length === 0
  const Icone = pronta ? CheckCircle2 : CupSoda
  return (
    <Link to={to} className={`flex items-center gap-3 p-4 ${caixa}`}>
      <Icone size={20} className={`shrink-0 ${pronta ? 'text-green-700 dark:text-green-400' : 'text-marca-700 dark:text-marca-400'}`} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-tight text-gray-900 dark:text-gray-100">{pronta ? 'Estoque contado' : 'Contar o estoque'}</span>
        <span className="block text-[11px] text-gray-500 dark:text-gray-400">
          {!contagem
            ? 'Carregando...'
            : pronta
              ? `${contagem.total} bebida${contagem.total === 1 ? '' : 's'} · ${contagem.unidades} unidade${contagem.unidades === 1 ? '' : 's'}`
              : contagem.contados > 0
                ? `${contagem.contados} de ${contagem.total} contados. Toque para continuar.`
                : 'As bebidas, pelo celular. Aparece no PC na hora.'}
        </span>
        {contagem && contagem.contados > 0 && !pronta && (
          <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
            <span className="block h-full rounded-full bg-marca-600" style={{ width: `${(contagem.contados / contagem.total) * 100}%` }} />
          </span>
        )}
      </span>
      <ChevronRight size={18} className="shrink-0 text-gray-500 opacity-60 dark:text-gray-400" aria-hidden />
    </Link>
  )
}

/** Última parte da noite, de fora a fora embaixo dos outros dois cartões. */
function CartaoEnviar({ to, titulo, texto, tom }: { to: string; titulo: string; texto: string; tom: 'feito' | 'proximo' | 'depois' }) {
  const Icone = tom === 'feito' ? CheckCircle2 : Send
  const cor = {
    feito: `${caixa} text-gray-900 dark:text-gray-100`,
    proximo: 'rounded-2xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 text-white shadow-md shadow-marca-900/20',
    depois: `${caixa} border-2 border-dashed border-marca-300 dark:border-marca-900 text-gray-900 dark:text-gray-100`,
  }[tom]
  const corIcone = { feito: 'text-green-700 dark:text-green-400', proximo: '', depois: 'text-marca-700 dark:text-marca-400' }[tom]
  return (
    <Link to={to} className={`flex items-center gap-3 p-4 ${cor}`}>
      <Icone size={20} className={`shrink-0 ${corIcone}`} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-tight">{titulo}</span>
        <span className={`block text-[11px] ${tom === 'proximo' ? 'font-medium text-white/85' : 'text-gray-500 dark:text-gray-400'}`}>{texto}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 opacity-60" aria-hidden />
    </Link>
  )
}

/** Cartão do que ainda não foi feito. O laranja cheio é o próximo passo. */
function CartaoAFazer({ to, icone: Icone, titulo, situacao, proximo }: { to: string; icone: LucideIcon; titulo: string; situacao: string; proximo: boolean }) {
  return proximo ? (
    <Link
      to={to}
      className="rounded-2xl bg-marca-700 hover:bg-marca-800 dark:bg-marca-700 dark:hover:bg-marca-600 text-white p-4 space-y-1.5 shadow-md shadow-marca-900/20"
    >
      <Icone size={20} />
      <p className="font-semibold leading-tight">{titulo}</p>
      <p className="text-[11px] font-medium text-white/85">{situacao}</p>
    </Link>
  ) : (
    <Link to={to} className={`${caixa} p-4 space-y-1.5 border-2 border-dashed border-marca-300 dark:border-marca-900`}>
      <Icone size={20} className="text-marca-700 dark:text-marca-400" />
      <p className="font-semibold leading-tight text-gray-900 dark:text-gray-100">{titulo}</p>
      <p className="text-[11px] text-gray-500 dark:text-gray-400">{situacao}</p>
    </Link>
  )
}
