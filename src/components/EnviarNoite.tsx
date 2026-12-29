import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ChevronRight, CircleAlert, FileText, Printer, Receipt, Save, Send, Store } from 'lucide-react'
import { FALTA_SISTEMA, formatarMoeda, STATUS_COLOR, STATUS_LABEL, totalVendasDoDia } from '../lib/calculations'
import type { Lugar } from '../lib/destino'
import { formatarHoraRascunho } from '../lib/draft'
import type { EnvioNoite, SituacaoEnvio } from '../lib/envioNoite'
import type { AbaNoite, ItemNoite } from '../lib/noite'
import { printsAntigos } from '../lib/prints'
import { resumoConsumo, resumoEstoque, resumoSecaoSangrias, sangriaSemMotivo } from '../lib/resumosRelatorio'
import type { SituacaoCopia } from '../lib/useCopia'
import type { FormFechamento } from '../lib/useFormFechamento'
import type { FormRelatorio } from '../lib/useFormRelatorio'
import { useLargo } from '../lib/useLargo'
import { CaixaErro } from './Avisos'
import BlocoLugar from './BlocoLugar'
import BlocoPrints from './BlocoPrints'
import EscolhaResponsavel from './EscolhaResponsavel'
import MensagemEscrita from './MensagemEscrita'
import MiniaturasPrints from './MiniaturasPrints'
import { Aviso, CabecalhoBloco } from './ui'

/** O que a pessoa pediu: mandar o PDF, copiar a mensagem escrita ou só salvar. Os três conferem e salvam antes. */
export type AcaoNoite = 'enviar' | 'copiar' | 'salvar'

interface Props {
  f: FormFechamento
  r: FormRelatorio
  /** Nada foi preenchido ainda, em nenhuma das duas partes. */
  vazia: boolean
  /** Abriu agora: ainda buscando o que já foi preenchido (em outro aparelho ou antes). */
  buscando: boolean
  /** Falta o nome de quem está no caixa (ou acabou de ser escolhido aqui). */
  perguntarNome: boolean
  /** O fechamento está vazio e não entra (só o relatório). */
  semCaixa: boolean
  /** O total do sistema ainda não foi preenchido: não dá para dizer se o caixa fechou. */
  faltaSistema: boolean
  itens: ItemNoite[]
  envio: EnvioNoite | null
  /** false = ainda buscando se a noite já foi enviada. */
  envioConferido: boolean
  situacao: SituacaoEnvio
  /** Noite que já passou (não cobra o envio). */
  antiga: boolean
  /** Tem algo preenchido que ainda não foi salvo. */
  faltaSalvar: boolean
  tudoSalvo: boolean
  /** Tentou salvar ou enviar e tem algo para arrumar ou confirmar antes. */
  perguntando: AcaoNoite | null
  ocupado: boolean
  erro: string | null
  aviso: string | null
  /** O dono também abre o relatório salvo (onde dá para excluir). */
  dono: boolean
  /** Produtos que entram na contagem do estoque (null = ainda buscando). */
  produtosEstoque: string[] | null
  /** O relatório escrito, para copiar e colar no WhatsApp (null = não tem nada preenchido). */
  mensagem: string | null
  copia: SituacaoCopia
  jaCopiou: boolean
  onIr: (aba: AbaNoite, lugar: Lugar) => void
  onNome: (nome: string) => void
  onSalvar: () => void
  onImprimir: () => void
  onRecibo: () => void
}

/** Terceira parte da noite: conferir tudo numa tela só, salvar e enviar o PDF. */
export default function EnviarNoite(p: Props) {
  const { f, r, vazia, semCaixa, situacao, envio, ocupado } = p
  const nome = f.c.responsavel.trim()
  const antigos = printsAntigos(r.c)
  const largo = useLargo()
  const mensagem = p.mensagem && <MensagemEscrita texto={p.mensagem} copia={p.copia} />

  return (
    <div className="space-y-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
      <div className="space-y-3 lg:space-y-4">
        <Situacao {...p} />

        {!vazia && p.perguntarNome && (
          <BlocoLugar lugar="quem-enviar">
            <section className="cartao p-4">
              <EscolhaResponsavel
                titulo="Quem está fechando o caixa?"
                value={f.c.responsavel}
                onChange={p.onNome}
                erro={p.perguntando && !nome ? 'Toque no nome de quem está fechando o caixa.' : null}
              />
            </section>
          </BlocoLugar>
        )}

        <ResumoFechamento f={f} semCaixa={semCaixa} buscando={p.buscando} faltaSistema={p.faltaSistema} onMudar={() => p.onIr('fechamento', 'lc')} />
        {largo && mensagem}
      </div>
      <div className="space-y-3 lg:space-y-4">
        <ResumoRelatorio r={r} quemFechou={nome} produtosEstoque={p.produtosEstoque} onIr={(lugar) => p.onIr('relatorio', lugar)} />

        {!vazia && (
          <>
            <BlocoLugar lugar="prints-enviar">
              <BlocoPrints
                titulo="Prints"
                subtitulo="São os mesmos do fechamento. Vão junto no PDF."
                imagem1={f.c.imagem1}
                imagem2={f.c.imagem2}
                onChange={f.mudar}
              >
                {antigos.length > 0 && <MiniaturasPrints prints={antigos} />}
              </BlocoPrints>
            </BlocoLugar>

            {!largo && mensagem}

            <section className="cartao p-4 space-y-3" aria-label="Outras opções">
              <h2 className="titulo-bloco">Outras opções</h2>
              <div className="grid grid-cols-2 gap-2">
                {p.faltaSalvar && (
                  <Opcao icone={<Save size={17} />} titulo="Só salvar" texto="Sem enviar agora" disabled={ocupado} onClick={p.onSalvar} />
                )}
                <Opcao icone={<Printer size={17} />} titulo="Impressão" texto="Noite toda, em 80 mm" disabled={ocupado} onClick={p.onImprimir} />
                {!semCaixa && (
                  <Opcao icone={<Receipt size={17} />} titulo="Recibo do caixa" texto="Só o fechamento, em 80 mm" disabled={ocupado} onClick={p.onRecibo} />
                )}
              </div>
              {(f.sinc.estado.banco || (p.dono && r.sinc.estado.banco)) && (
                <p className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] font-semibold text-gray-700 dark:text-gray-200">
                  {f.sinc.estado.banco && (
                    <Link to={`/fechamento/${f.sinc.estado.banco.id}`} className="underline underline-offset-2">
                      Ver o fechamento salvo
                    </Link>
                  )}
                  {p.dono && r.sinc.estado.banco && (
                    <Link to={`/relatorios/${r.sinc.estado.banco.id}`} className="underline underline-offset-2">
                      Ver o relatório salvo
                    </Link>
                  )}
                </p>
              )}
            </section>
          </>
        )}

        {situacao === 'enviado' && envio && (
          <Link to="/hoje" className="botao-secundario flex min-h-12 items-center justify-center text-sm">
            Voltar ao início
          </Link>
        )}
      </div>
    </div>
  )
}

/** O que falta, o que conferir ou "noite entregue": sempre a primeira coisa da tela. */
function Situacao(p: Props) {
  const { vazia, itens, envio, situacao, perguntando, erro, aviso, onIr } = p
  const mensagens = (
    <>
      {erro && <CaixaErro>{erro}</CaixaErro>}
      {aviso && <Aviso tom="sucesso">{aviso}</Aviso>}
    </>
  )

  if (situacao === 'enviado' && envio) {
    const hora = formatarHoraRascunho(envio.em)
    return (
      <>
        {mensagens}
        <section role="status" aria-label="Noite entregue" className="cartao p-5 text-center space-y-1.5">
          <CheckCircle2 size={36} className="mx-auto text-green-700 dark:text-green-400" aria-hidden />
          <h2 className="text-lg font-extrabold text-gray-900 dark:text-gray-50">Noite entregue</h2>
          <p className="text-sm text-gray-700 dark:text-gray-200">
            {envio.como === 'baixado'
              ? `Tudo salvo e PDF baixado ${hora}. Agora é só anexar no WhatsApp.`
              : `Tudo salvo e PDF enviado ${hora}.`}
          </p>
          {!p.jaCopiou && (
            <p className="text-sm text-gray-700 dark:text-gray-200">
              Quer mandar também o relatório escrito? Toque em <strong>Copiar mensagem</strong>, aqui embaixo.
            </p>
          )}
          <p className="text-sm font-semibold text-green-700 dark:text-green-400">Bom descanso!</p>
        </section>
      </>
    )
  }

  if (vazia) {
    return (
      <>
        {mensagens}
        <section aria-label="Antes de enviar" className="cartao p-4 space-y-1">
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-gray-900 dark:text-gray-100">
            <Send size={17} className="text-marca-700 dark:text-marca-400" aria-hidden /> Aqui você confere e envia a noite
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {p.buscando
              ? 'Buscando o que já foi preenchido nesta noite...'
              : 'Ainda não tem nada preenchido. Conforme preencher o fechamento e o relatório, o resumo aparece aqui, com o que estiver faltando.'}
          </p>
        </section>
      </>
    )
  }

  if (itens.length === 0) {
    const [titulo, texto] = nadaPendente(p)
    return (
      <>
        {mensagens}
        <section aria-label="Antes de enviar" className="cartao p-4">
          <p className="flex items-start gap-2.5 text-sm text-gray-700 dark:text-gray-200">
            <CheckCircle2 size={20} className="shrink-0 text-green-700 dark:text-green-400" aria-hidden />
            <span>
              <strong className="block text-[15px] text-gray-900 dark:text-gray-100">{titulo}</strong>
              {texto}
            </span>
          </p>
        </section>
      </>
    )
  }

  const faltas = itens.filter((i) => i.tipo === 'falta')
  const conferir = itens.filter((i) => i.tipo === 'confira')
  const titulo = !perguntando
    ? 'Antes de enviar'
    : faltas.length > 0
      ? `Falta isto para poder ${perguntando === 'copiar' ? 'copiar' : 'salvar'}`
      : `Confira antes de ${perguntando}`
  const borda = !perguntando ? '' : faltas.length > 0 ? 'ring-2 ring-red-500 dark:ring-red-700' : 'ring-2 ring-amber-500 dark:ring-amber-600'
  return (
    <>
      {mensagens}
      <section role={perguntando ? 'alert' : undefined} aria-label={titulo} className={`cartao p-4 space-y-2 ${borda}`}>
        <h2 className="flex items-center gap-2 text-[15px] font-bold text-gray-900 dark:text-gray-100">
          <CircleAlert size={18} className={faltas.length > 0 ? 'text-red-600 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'} aria-hidden />
          {titulo}
        </h2>
        {situacao === 'mudou' && <p className="text-sm text-gray-700 dark:text-gray-200">Mudou depois de enviar: salve e envie de novo.</p>}
        {/* Primeiro o que não deixa salvar; depois o que pode estar certo, mas vale olhar. */}
        <Itens itens={faltas} onIr={onIr} />
        {faltas.length > 0 && conferir.length > 0 && <p className="titulo-bloco pt-2">Confira também</p>}
        <Itens itens={conferir} onIr={onIr} />
      </section>
    </>
  )
}

/** Título e texto de quando não tem nada para arrumar nem conferir. */
function nadaPendente({ situacao, tudoSalvo, envio, envioConferido, antiga }: Props): [titulo: string, texto: string] {
  if (situacao === 'mudou') return ['Mudou depois de enviar', 'Envie o PDF de novo, para ficar igual ao que está no sistema.']
  if (!tudoSalvo) return ['Tudo preenchido', 'Dê uma olhada no resumo e toque em Salvar e enviar, aqui embaixo.']
  if (!envio && !envioConferido) return ['Tudo salvo', 'Conferindo se já foi enviado...']
  if (antiga) return ['Tudo salvo', 'Para mandar o PDF desta noite, toque em Enviar, aqui embaixo.']
  return ['Tudo salvo. Falta só enviar', 'Toque em Enviar, aqui embaixo.']
}

/** Cada coisa a arrumar ou conferir, com o botão que leva até ela. */
function Itens({ itens, onIr }: Pick<Props, 'itens' | 'onIr'>) {
  if (itens.length === 0) return null
  return (
    <ul className="divide-y divide-gray-200 dark:divide-gray-800">
      {itens.map((i) => (
        <li key={i.texto} className="flex items-center gap-3 py-2.5 last:pb-0">
          <span className={`min-w-0 flex-1 text-sm ${i.tipo === 'falta' ? 'font-semibold text-red-800 dark:text-red-300' : 'text-gray-800 dark:text-gray-200'}`}>
            {i.texto}
          </span>
          <button
            type="button"
            onClick={() => onIr(i.aba, i.lugar)}
            className="botao-secundario min-h-10 shrink-0 px-3.5 text-[13px]"
          >
            {i.acao}
          </button>
        </li>
      ))}
    </ul>
  )
}

function BotaoMudar({ texto, onClick }: { texto: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${texto} o fechamento`}
      className="botao-secundario min-h-10 shrink-0 px-3.5 text-[13px]"
    >
      {texto}
    </button>
  )
}

function ResumoFechamento({ f, semCaixa, buscando, faltaSistema, onMudar }: Pick<Props, 'f' | 'semCaixa' | 'buscando' | 'faltaSistema'> & { onMudar: () => void }) {
  const { c, resultado } = f
  const vendas = totalVendasDoDia(c)
  const linhas: [string, string][] = [
    ['Caixa', formatarMoeda(resultado.totalCaixa)],
    ['Sistema', formatarMoeda(resultado.totalSistema)],
    ['Dinheiro de abertura', formatarMoeda(c.lc.dinheiroAbertura)],
    ...(c.suprimento > 0 ? [['Suprimento', formatarMoeda(c.suprimento)] as [string, string]] : []),
    ['Dinheiro no fechamento', formatarMoeda(c.lc.dinheiroFechamento)],
  ]
  return (
    <section className="cartao p-4 space-y-3" aria-label="Resumo do fechamento">
      <CabecalhoBloco
        icone={Store}
        titulo="Fechamento do caixa"
        subtitulo={c.responsavel.trim() ? `Fechado por ${c.responsavel.trim()}` : undefined}
        acao={<BotaoMudar texto={semCaixa ? 'Preencher' : 'Mudar'} onClick={onMudar} />}
      />
      {semCaixa ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">{buscando ? 'Buscando...' : 'Nada preenchido ainda.'}</p>
      ) : (
        <>
          {faltaSistema ? (
            <p className={`rounded-xl border-2 px-3.5 py-2.5 text-sm font-semibold ${FALTA_SISTEMA.cor}`}>{FALTA_SISTEMA.texto}</p>
          ) : (
            <div className={`flex items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2.5 ${STATUS_COLOR[resultado.status]}`}>
              <span className="text-sm font-extrabold tracking-wide">{STATUS_LABEL[resultado.status]}</span>
              {resultado.status !== 'fechou' && (
                <span className="text-base font-extrabold tabular-nums">{formatarMoeda(Math.abs(resultado.diferencaFinal))}</span>
              )}
            </div>
          )}
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between gap-3 text-gray-900 dark:text-gray-100">
              <dt className="font-semibold">Vendas da noite</dt>
              <dd className="font-bold tabular-nums">{vendas === null ? '—' : formatarMoeda(vendas)}</dd>
            </div>
            {linhas.map(([rotulo, valor]) => (
              <div key={rotulo} className="flex justify-between gap-3 text-gray-600 dark:text-gray-300">
                <dt>{rotulo}</dt>
                <dd className="tabular-nums">{valor}</dd>
              </div>
            ))}
          </dl>
          {c.observacoes.trim() && (
            <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-line">
              <span className="font-semibold">Observações:</span> {c.observacoes.trim()}
            </p>
          )}
        </>
      )}
    </section>
  )
}

function ResumoRelatorio({ r, quemFechou, produtosEstoque, onIr }: { r: FormRelatorio; quemFechou: string; produtosEstoque: string[] | null; onIr: (lugar: Lugar) => void }) {
  const { c } = r
  const estoque = resumoEstoque(c.estoqueQuente, produtosEstoque)
  const outro = c.responsavel.trim() && c.responsavel.trim() !== quemFechou ? c.responsavel.trim() : ''
  const partes: { lugar: Lugar; titulo: string; resumo: string; vazio: boolean; alerta?: boolean }[] = [
    { lugar: 'consumo', titulo: 'Consumo de funcionários', resumo: resumoConsumo(c.consumoLojaMensal, 'Nenhum'), vazio: c.consumoLojaMensal.length === 0 },
    { lugar: 'motoboys', titulo: 'Consumo dos motoboys', resumo: resumoConsumo(c.consumoLojaMotoboys, 'Nenhum'), vazio: c.consumoLojaMotoboys.length === 0 },
    { lugar: 'cortesia', titulo: 'Cortesia a clientes', resumo: resumoConsumo(c.cortesiaClientes, 'Nenhuma'), vazio: c.cortesiaClientes.length === 0 },
    {
      lugar: 'sangrias',
      titulo: 'Sangrias e vales',
      resumo: resumoSecaoSangrias(c.sangrias, r.vales ?? []),
      vazio: c.sangrias.length === 0 && !r.vales?.length,
      alerta: sangriaSemMotivo(c.sangrias),
    },
    { lugar: 'estoque', titulo: 'Estoque quente', resumo: estoque, vazio: estoque === 'Nada contado' },
  ]
  return (
    <section className="cartao p-4 space-y-2" aria-label="Resumo do relatório">
      <CabecalhoBloco icone={FileText} titulo="Relatório da noite" subtitulo={outro ? `Feito por ${outro}` : 'Toque numa parte para abrir.'} />
      <ul className="divide-y divide-gray-200 dark:divide-gray-800">
        {partes.map((x) => (
          <li key={x.lugar}>
            <button type="button" onClick={() => onIr(x.lugar)} className="linha-toque -mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 py-2.5 text-left">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">{x.titulo}</span>
                <span
                  className={`block text-[13px] ${
                    x.alerta
                      ? 'font-semibold text-red-700 dark:text-red-400'
                      : x.vazio
                        ? 'text-gray-600 dark:text-gray-300'
                        : 'font-semibold text-gray-900 dark:text-gray-100'
                  }`}
                >
                  {x.resumo}
                </span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-gray-400 dark:text-gray-500" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Opcao({ icone, titulo, texto, disabled, onClick }: { icone: ReactNode; titulo: string; texto: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="botao-secundario flex min-h-14 items-center gap-2.5 px-3 py-2 text-left"
    >
      <span className="shrink-0 text-gray-600 dark:text-gray-300" aria-hidden>
        {icone}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{titulo}</span>
        <span className="block text-xs leading-tight font-normal text-gray-600 dark:text-gray-300">{texto}</span>
      </span>
    </button>
  )
}
