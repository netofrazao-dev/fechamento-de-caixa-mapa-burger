import { useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { CaixaErro, PainelAvisos } from '../components/Avisos'
import CampoMoeda from '../components/CampoMoeda'
import SeletorFuncionarios from '../components/SeletorFuncionarios'
import { Aviso, CabecalhoPagina, Carregando, Pagina } from '../components/ui'
import { formatarMoeda } from '../lib/calculations'
import { plural } from '../lib/texto'
import { hojeDaLoja as hoje } from '../lib/turno'
import { useDados } from '../lib/useDados'
import { atualizarVale, buscarFechamentoDoMes, buscarValePorId, criarVale, listarValesDoMes, mensagemDeErro } from '../lib/valeService'
import { avisosVale, dataValida, nomeMes, normalizarNome, OBSERVACAO_MAX, somarValores, validarVale } from '../lib/vales'
import type { Vale, ValeInput } from '../types/fechamento'

const mesSemAno = (mes: string) => nomeMes(mes).split(' de ')[0]

/** Lançar um vale novo ou corrigir um já lançado. */
export default function NovoVale() {
  const { id } = useParams<{ id: string }>()
  const [params] = useSearchParams()
  const { dados: vale, erro, carregando, recarregar } = useDados(id ? `vale|${id}` : null, () => buscarValePorId(id!), { erro: 'Não consegui abrir o vale.' })
  const voltar = { para: `/vales?mes=${params.get('mes') || (vale?.data ?? hoje()).slice(0, 7)}`, texto: 'Voltar aos vales' }

  if (!id || (vale && !vale.excluidoEm)) return <Formulario key={id ?? 'novo'} original={vale} voltar={voltar} />
  return (
    <Pagina>
      <CabecalhoPagina titulo="Editar vale" voltar={voltar} />
      {erro && <CaixaErro onTentarDeNovo={recarregar}>{erro}</CaixaErro>}
      {carregando && <Carregando linhas={3} />}
      {vale?.excluidoEm && (
        <Aviso tom="atencao">Este vale foi excluído ({vale.motivoExclusao}). Para mudar, restaure primeiro na lista de vales excluídos.</Aviso>
      )}
    </Pagina>
  )
}

function Formulario({ original, voltar }: { original: Vale | null; voltar: { para: string; texto: string } }) {
  const navigate = useNavigate()
  const [funcionario, setFuncionario] = useState<string[]>(original ? [original.funcionario] : [])
  const [data, setData] = useState(original?.data ?? hoje())
  const [valor, setValor] = useState(original?.valor ?? 0)
  const [observacao, setObservacao] = useState(original?.observacao ?? '')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [pendencia, setPendencia] = useState<{ avisos: string[]; outro: boolean; input: ValeInput } | null>(null)
  const [sucesso, setSucesso] = useState<string | null>(null)
  // Trava contra toque duplo no botão (o estado do React demora um render)
  const travado = useRef(false)
  // Avisos e erros aparecem embaixo: rola a tela até eles para não passarem despercebidos
  const alertas = useRef<HTMLDivElement>(null)

  // Vales e situação do mês da data escolhida (para avisar repetido ou mês fechado)
  const mes = dataValida(data) ? data.slice(0, 7) : null
  const doMes = useDados(mes && `vale-novo|${mes}`, async () => ({ vales: await listarValesDoMes(mes!), fechamento: await buscarFechamentoDoMes(mes!) }), {
    erro: 'Não consegui conferir os vales do mês.',
  })
  const fechado = Boolean(doMes.dados?.fechamento)
  const nome = funcionario[0] ?? ''
  const jaPegou = useMemo(() => {
    if (!doMes.dados || !nome) return null
    const dele = doMes.dados.vales.filter((v) => !v.excluidoEm && v.id !== original?.id && normalizarNome(v.funcionario) === normalizarNome(nome))
    return { total: somarValores(dele.map((v) => v.valor)), quantos: dele.length }
  }, [doMes.dados, nome, original])

  const input: ValeInput = { funcionario: nome, data, valor, observacao: observacao.trim() }
  // Mudou algo depois dos avisos? Então a confirmação não vale mais.
  const confirmar = pendencia && JSON.stringify(pendencia.input) === JSON.stringify(input) ? pendencia : null

  function mostrarAlertas() {
    requestAnimationFrame(() => alertas.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
  }

  async function salvar(outro: boolean, confirmado = false) {
    if (travado.current || fechado) return
    setErro(null)
    setSucesso(null)
    const erros = validarVale(input)
    if (erros.length > 0) {
      setErro(erros.join(' '))
      mostrarAlertas()
      return
    }
    if (!confirmado) {
      const avisos = avisosVale(input, { hoje: hoje(), existentes: doMes.dados?.vales ?? [], idEditando: original?.id })
      if (!doMes.dados) avisos.unshift('Não consegui conferir os vales já lançados nesse mês (sem conexão?). Confira se este vale já não foi lançado.')
      if (avisos.length > 0) {
        setPendencia({ avisos, outro, input })
        mostrarAlertas()
        return
      }
    }
    setPendencia(null)
    travado.current = true
    setSalvando(true)
    try {
      const v = original ? await atualizarVale(original.id, input) : await criarVale(input)
      const salvo = `Vale de ${formatarMoeda(v.valor)} para ${v.funcionario} salvo.`
      if (!outro) {
        navigate(`/vales?mes=${v.data.slice(0, 7)}`, { replace: true, state: { salvo } })
        return
      }
      setSucesso(salvo)
      doMes.recarregar()
      setValor(0)
      setObservacao('')
      setFuncionario([])
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não consegui salvar o vale.'))
      mostrarAlertas()
    } finally {
      travado.current = false
      setSalvando(false)
    }
  }

  const rotulo = 'text-sm font-semibold text-gray-800 dark:text-gray-100'
  const mesMudou = original && mes && original.data.slice(0, 7) !== mes
  return (
    <Pagina rodape>
      <CabecalhoPagina titulo={original ? 'Editar vale' : 'Novo vale'} subtitulo="Adiantamento descontado do salário do mês." voltar={voltar} />
      {sucesso && <Aviso tom="sucesso">{sucesso}</Aviso>}
      {fechado && mes && (
        <Aviso tom="atencao" icone={Lock}>
          {nomeMes(mes)} já foi fechado: não dá para lançar nem mudar vales nele. Se precisar, reabra o mês na tela de Vales.
        </Aviso>
      )}

      <section aria-label="Funcionário" className="cartao space-y-3 p-4">
        <h2 className={rotulo}>Para quem é o vale?</h2>
        <SeletorFuncionarios value={funcionario} onChange={setFuncionario} unico />
        {jaPegou && mes && (
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {jaPegou.quantos === 0
              ? `${nome} ainda não pegou vale em ${mesSemAno(mes)}.`
              : `${nome} já pegou ${formatarMoeda(jaPegou.total)} em ${plural(jaPegou.quantos, 'vale')} em ${mesSemAno(mes)}` +
                (valor > 0 ? `. Com este, ${formatarMoeda(somarValores([jaPegou.total, valor]))}.` : '.')}
          </p>
        )}
      </section>

      <section aria-label="Dados do vale" className="cartao grid grid-cols-2 gap-4 p-4">
        <CampoMoeda label="Valor do vale" value={valor} onChange={setValor} somavel={false} />
        <label className="flex min-w-0 flex-col gap-1">
          <span className="text-[13px] font-medium text-gray-600 dark:text-gray-300">Data</span>
          <input type="date" required className="campo" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <label className="col-span-2 flex flex-col gap-1">
          <span className="text-[13px] font-medium text-gray-600 dark:text-gray-300">Observação (opcional)</span>
          <input
            maxLength={OBSERVACAO_MAX}
            placeholder="Ex: adiantamento para comprar remédio"
            className="campo"
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
          />
        </label>
        {mesMudou && (
          <p className="col-span-2 text-sm font-medium text-amber-800 dark:text-amber-300">
            O vale vai sair de {nomeMes(original.data.slice(0, 7))} e passar para {nomeMes(mes)}.
          </p>
        )}
      </section>

      {doMes.erro && <Aviso tom="atencao">{doMes.erro}</Aviso>}
      <div ref={alertas} className="scroll-mb-44 space-y-3">
        {erro && <CaixaErro>{erro}</CaixaErro>}
        {confirmar && <PainelAvisos avisos={confirmar.avisos} onCorrigir={() => setPendencia(null)} onConfirmar={() => void salvar(confirmar.outro, true)} ocupado={salvando} />}
      </div>

      <div className="rodape-fixo p-3">
        <div className="mx-auto flex max-w-2xl gap-2 lg:max-w-3xl lg:px-8">
          {!original && (
            <button type="button" disabled={salvando || fechado} onClick={() => void salvar(true)} className="botao-secundario min-h-12 flex-1 text-sm">
              Salvar e lançar outro
            </button>
          )}
          <button type="button" disabled={salvando || fechado} onClick={() => void salvar(false)} className="botao-primario min-h-12 flex-1 text-sm">
            {salvando ? 'Salvando...' : original ? 'Salvar alterações' : 'Salvar'}
          </button>
        </div>
      </div>
    </Pagina>
  )
}
