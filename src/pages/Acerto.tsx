import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileDown, HandCoins, Share2, Sheet, UserX } from 'lucide-react'
import { CaixaErro } from '../components/Avisos'
import { Lancamento, LegendaDasPartes, LinhaPessoa, TravaDoMes } from '../components/ContaDoMes'
import { Abas, CabecalhoPagina, Carregando, NumeroDestaque, Pagina, SeletorMes, Vazio } from '../components/ui'
import { calcularAcerto, divergenciasAcerto, gerarCsvAcerto, type ConsumoDoMes, type LinhaAcerto } from '../lib/acerto'
import { atribuirConsumo, buscarAcerto, fecharAcerto, reabrirAcerto } from '../lib/acertoService'
import { baixarArquivo, podeCompartilharArquivos } from '../lib/arquivos'
import { formatarMoeda } from '../lib/calculations'
import { formatarDiaMes, limitesDoMes } from '../lib/datas'
import { mensagemErro } from '../lib/erros'
import { listarFuncionarios } from '../lib/funcionarioService'
import { abasDosFuncionarios } from '../lib/navegacao'
import { carregarPdf } from '../lib/pdfSobDemanda'
import { listarRelatorios } from '../lib/relatorioService'
import { plural } from '../lib/texto'
import { mesDaLoja } from '../lib/turno'
import { useDados } from '../lib/useDados'
import { listarValesDoMes } from '../lib/valeService'
import { mesValido, nomeMes, rotuloMes } from '../lib/vales'
import type { AcertoFechado, Funcionario, RelatorioDiario, Vale } from '../types/fechamento'

interface Dados {
  vales: Vale[]
  relatorios: RelatorioDiario[]
  funcionarios: Funcionario[]
  acerto: AcertoFechado | null
}

/** Vales + consumo na loja: quanto descontar do salário de cada um. */
export default function Acerto() {
  const [params, setParams] = useSearchParams()
  const mesUrl = params.get('mes')
  const mes = mesUrl && mesValido(mesUrl) ? mesUrl : mesDaLoja()
  const { dados, erro, carregando, recarregar } = useDados<Dados>(
    `acerto|${mes}`,
    async () => {
      const { inicio, fim } = limitesDoMes(mes)
      const [vales, relatorios, funcionarios, acerto] = await Promise.all([
        listarValesDoMes(mes),
        listarRelatorios({ dataInicio: inicio, dataFim: fim }),
        listarFuncionarios({ incluirInativos: true }),
        buscarAcerto(mes),
      ])
      return { vales, relatorios, funcionarios, acerto }
    },
    { erro: 'Não consegui carregar o acerto.' },
  )
  return (
    <Pagina larga>
      <Abas soCelular rotulo="Vales e acerto" abas={abasDosFuncionarios(mes)} atual="/acerto" />
      <CabecalhoPagina titulo="Acerto do mês" subtitulo="Vales + consumo na loja = quanto descontar do salário de cada um." />
      <SeletorMes mes={mes} nome={nomeMes(mes)} onTrocar={(novo) => mesValido(novo) && setParams({ mes: novo }, { replace: true })} />
      {erro && <CaixaErro onTentarDeNovo={recarregar}>{erro}</CaixaErro>}
      {carregando && <Carregando destaque linhas={5} />}
      {dados && <DoMes key={mes} mes={mes} dados={dados} onMudou={recarregar} />}
    </Pagina>
  )
}

function DoMes({ mes, dados, onMudou }: { mes: string; dados: Dados; onMudou: () => void }) {
  const { acerto, funcionarios } = dados
  const resultado = useMemo(() => calcularAcerto(dados), [dados])
  const { linhas, semFuncionario } = resultado
  const [erro, setErro] = useState<string | null>(null)
  const nome = nomeMes(mes).split(' de ')[0]
  const porValor = [...linhas].sort((a, b) => b.total - a.total)

  async function exportarPdf(opcoes: { compartilhar?: boolean; somente?: LinhaAcerto } = {}) {
    setErro(null)
    try {
      const pdf = await carregarPdf()
      await pdf.gerarPdfAcerto({
        mes,
        linhas: (opcoes.somente ? [opcoes.somente] : linhas).map((l) => ({
          funcionario: l.funcionario,
          totalVales: l.totalVales,
          totalConsumo: l.totalConsumo,
          total: l.total,
          vales: l.vales.map((v) => ({ data: v.data, valor: v.valor, observacao: v.observacao })),
          consumo: l.consumo.map((c) => ({ data: c.data, item: c.item, valor: c.valor })),
        })),
        fechadoEm: acerto?.fechadoEm ?? null,
        somenteExtratos: Boolean(opcoes.somente),
        compartilhar: opcoes.compartilhar,
      })
    } catch (e) {
      setErro(mensagemErro(e, 'Não consegui gerar o PDF.'))
    }
  }

  return (
    <>
      {erro && <CaixaErro>{erro}</CaixaErro>}
      {linhas.length > 0 && (
        <section aria-label="Total do mês" className="cartao-destaque space-y-3.5 p-4 lg:flex lg:items-end lg:justify-between lg:gap-8 lg:space-y-0 lg:p-5">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 lg:flex lg:items-end lg:gap-12">
            <div className="col-span-2">
              <NumeroDestaque grande rotulo={`Total a descontar em ${nome}`} valor={formatarMoeda(resultado.total)} />
            </div>
            <NumeroDestaque rotulo="Vales" valor={formatarMoeda(resultado.totalVales)} />
            <NumeroDestaque rotulo="+ Consumo na loja" valor={formatarMoeda(resultado.totalConsumo)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => exportarPdf()} className="botao-claro">
              <FileDown size={16} aria-hidden /> PDF com assinaturas
            </button>
            {podeCompartilharArquivos() && (
              <button type="button" onClick={() => exportarPdf({ compartilhar: true })} className="botao-claro">
                <Share2 size={16} aria-hidden /> Enviar
              </button>
            )}
            <button type="button" onClick={() => baixarArquivo(gerarCsvAcerto(rotuloMes(mes), resultado), `acerto_${mes}.csv`, 'text/csv;charset=utf-8')} className="botao-claro">
              <Sheet size={16} aria-hidden /> Planilha
            </button>
          </div>
        </section>
      )}

      {semFuncionario.length > 0 && (
        <section aria-label="Consumo sem funcionário" className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/40">
          <div className="text-amber-950 dark:text-amber-200">
            <h2 className="flex items-center gap-1.5 text-sm font-bold">
              <UserX size={17} className="shrink-0" aria-hidden /> {plural(semFuncionario.length, 'consumo')} sem saber de quem é
            </h2>
            <p className="mt-0.5 text-sm">O nome escrito no relatório não está no cadastro. Diga quem foi para entrar na conta da pessoa.</p>
          </div>
          <ul className="space-y-3">
            {semFuncionario.map((c) => (
              <DizerQuemFoi key={`${c.relatorioId}-${c.indice}`} consumo={c} funcionarios={funcionarios} onCorrigiu={onMudou} />
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-4 lg:space-y-0">
        {linhas.length === 0 ? (
          <Vazio icone={HandCoins} titulo={`Nada para descontar em ${nome}`}>
            Aqui aparecem os vales e o que cada funcionário consumiu na loja.
          </Vazio>
        ) : (
          <section aria-label="Desconto de cada um" className="cartao overflow-hidden">
            <LegendaDasPartes />
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {porValor.map((l) => (
                <LinhaPessoa
                  key={l.funcionarioId}
                  nome={l.funcionario}
                  selo={!l.ativo && <span className="ml-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">desativado</span>}
                  detalhe={`Vales ${formatarMoeda(l.totalVales)} · Consumo ${formatarMoeda(l.totalConsumo)}`}
                  partes={[
                    { nome: 'Vales', valor: l.totalVales },
                    { nome: 'Consumo na loja', valor: l.totalConsumo },
                  ]}
                  maior={porValor[0].total}
                >
                  {l.vales.length > 0 && (
                    <div>
                      <h3 className="titulo-bloco">Vales</h3>
                      {l.vales.map((v) => (
                        <Lancamento key={v.id} data={v.data} texto={v.observacao} valor={v.valor} />
                      ))}
                    </div>
                  )}
                  {l.consumo.length > 0 && (
                    <div>
                      <h3 className="titulo-bloco">Consumo na loja</h3>
                      {l.consumo.map((c) => (
                        <Link key={`${c.relatorioId}-${c.indice}`} to={`/relatorios/${c.relatorioId}`} title="Abrir o relatório" className="linha-toque -mx-2 block rounded-lg px-2">
                          <Lancamento data={c.data} texto={c.item} valor={c.valor} />
                        </Link>
                      ))}
                    </div>
                  )}
                  <button type="button" onClick={() => exportarPdf({ somente: l })} className="flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-gray-700 hover:underline dark:text-gray-200">
                    <FileDown size={15} aria-hidden /> Folha de assinatura de {l.funcionario} (PDF)
                  </button>
                </LinhaPessoa>
              ))}
            </div>
          </section>
        )}

        {(linhas.length > 0 || acerto) && (
          <TravaDoMes
            mes={mes}
            oQue="o acerto"
            fechado={
              acerto && {
                em: acerto.fechadoEm,
                frase: `${acerto.usuario ? `Por ${acerto.usuario}. ` : ''}Total de ${formatarMoeda(acerto.total)}. Vales e consumo deste mês estão travados.`,
                observacao: acerto.observacao,
              }
            }
            divergencias={acerto ? divergenciasAcerto(acerto.resumo, linhas) : []}
            pessoas={linhas.map((l) => ({ nome: l.funcionario, total: l.total }))}
            impedido={semFuncionario.length > 0 ? 'Antes, diga de quem é cada consumo sem funcionário.' : null}
            onFechar={(observacao) => fecharAcerto(mes, observacao)}
            onReabrir={(motivo) => reabrirAcerto(mes, motivo)}
            onMudou={onMudou}
          >
            <ol className="space-y-2.5 text-sm text-gray-700 dark:text-gray-200">
              {['Confira o valor de cada pessoa na lista.', 'Baixe o PDF e peça a assinatura de cada um.', 'Depois de descontar no salário, feche: vales e consumo do mês ficam travados.'].map(
                (passo, i) => (
                  <li key={passo} className="flex gap-2.5">
                    <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-bold text-gray-700 dark:bg-gray-800 dark:text-gray-200">
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{passo}</span>
                  </li>
                ),
              )}
            </ol>
          </TravaDoMes>
        )}
      </div>
    </>
  )
}

/** Consumo com um nome que não está no cadastro: a pessoa certa é escolhida aqui. */
function DizerQuemFoi({ consumo, funcionarios, onCorrigiu }: { consumo: ConsumoDoMes; funcionarios: Funcionario[]; onCorrigiu: () => void }) {
  const [escolhido, setEscolhido] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const pessoa = funcionarios.find((f) => f.id === escolhido)
  async function confirmar() {
    if (!pessoa || salvando) return
    setSalvando(true)
    setErro(null)
    try {
      await atribuirConsumo(consumo, pessoa)
      onCorrigiu()
    } catch (e) {
      setErro(mensagemErro(e, 'Não consegui corrigir.'))
      setSalvando(false)
    }
  }
  return (
    <li className="space-y-2 border-t border-amber-200/80 pt-3 dark:border-amber-900/60">
      <p className="text-sm text-gray-900 dark:text-gray-100">
        <strong>“{consumo.pessoa || 'sem nome'}”</strong> · {consumo.item || 'consumo'} · <span className="tabular-nums">{formatarMoeda(consumo.valor)}</span> ·{' '}
        <Link to={`/relatorios/${consumo.relatorioId}`} className="underline underline-offset-2">
          relatório de {formatarDiaMes(consumo.data)}
        </Link>
      </p>
      <div className="flex gap-2 lg:max-w-lg">
        <select aria-label={`Quem consumiu ${consumo.item}`} className="campo" value={escolhido} onChange={(e) => setEscolhido(e.target.value)}>
          <option value="">Quem foi?</option>
          {funcionarios
            .filter((f) => f.ativo)
            .map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
        </select>
        <button type="button" disabled={!pessoa || salvando} onClick={confirmar} className="botao-primario shrink-0 px-4 text-sm">
          {salvando ? 'Salvando...' : 'Confirmar'}
        </button>
      </div>
      {erro && (
        <p role="alert" className="text-sm font-semibold text-red-800 dark:text-red-300">
          {erro}
        </p>
      )}
    </li>
  )
}
