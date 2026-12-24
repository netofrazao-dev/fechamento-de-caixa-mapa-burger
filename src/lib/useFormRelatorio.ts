import { useCallback, useEffect, useState } from 'react'
import { buscarAcerto } from './acertoService'
import { chaveRelatorioDoDia, DOC_RELATORIO } from './documentos'
import { mensagemErro } from './erros'
import { listarFuncionarios } from './funcionarioService'
import { completarRelatorio, RELATORIO_VAZIO, type ConteudoRelatorio } from './mesclagem'
import { legadoRelatorio } from './rascunhosLegados'
import { adaptadorRelatorio, buscarRegistroRelatorio } from './relatorioService'
import type { RegistroBanco } from './sincronia'
import { useAtualizarAoVoltar } from './useAtualizarAoVoltar'
import { useSincronia } from './useSincronia'
import { listarValesDoDia } from './valeService'
import { dataValida } from './vales'
import type { Funcionario, Turno, Vale } from '../types/fechamento'

interface Opcoes {
  /** Edição de um relatório salvo. Sem id: o relatório do dia (novo ou já salvo). */
  id?: string
  dia: string
  turno: Turno
}

export type FormRelatorio = ReturnType<typeof useFormRelatorio>

const SEM_VALES: Vale[] = []

/**
 * O relatório que está sendo preenchido: o conteúdo da tela, ligado à sincronia (rascunho guardado
 * sozinho, outro aparelho, versão salva), com os funcionários e os vales do dia.
 */
export function useFormRelatorio({ id, dia, turno: turnoDoLink }: Opcoes) {
  const [c, setC] = useState<ConteudoRelatorio>(() => RELATORIO_VAZIO(dia))
  const mudar = useCallback((m: Partial<ConteudoRelatorio>) => setC((atual) => ({ ...atual, ...m })), [])
  const aplicar = useCallback((x: ConteudoRelatorio) => setC(completarRelatorio(x)), [])

  // Editando: busca o relatório salvo primeiro (para saber de que dia e turno ele é).
  const [turno, setTurno] = useState<Turno>(turnoDoLink)
  const [registro, setRegistro] = useState<RegistroBanco<ConteudoRelatorio> | null>(null)
  const [carregando, setCarregando] = useState(Boolean(id))
  const [erroCarregar, setErroCarregar] = useState<string | null>(null)
  useEffect(() => {
    if (!id) return
    let ativo = true
    buscarRegistroRelatorio(id)
      .then((r) => {
        if (!ativo) return
        setTurno(r.turno)
        setRegistro(r)
      })
      .catch((e) => ativo && setErroCarregar(mensagemErro(e, 'Não consegui carregar o relatório.')))
      .finally(() => ativo && setCarregando(false))
    return () => {
      ativo = false
    }
  }, [id])

  const [funcionarios, setFuncionarios] = useState<Funcionario[] | undefined>(undefined)
  useEffect(() => {
    listarFuncionarios({ incluirInativos: true })
      .then(setFuncionarios)
      .catch(() => setFuncionarios(undefined))
  }, [])

  // Acerto do mês fechado: o consumo de funcionários não muda mais.
  const { data } = c
  const mes = dataValida(data) ? data.slice(0, 7) : null
  const [acerto, setAcerto] = useState<{ mes: string; fechado: boolean } | null>(null)
  useEffect(() => {
    if (!mes) return
    let ativo = true
    buscarAcerto(mes)
      .then((a) => ativo && setAcerto({ mes, fechado: Boolean(a) }))
      .catch(() => ativo && setAcerto({ mes, fechado: false }))
    return () => {
      ativo = false
    }
  }, [mes])
  const consumoTravado = acerto?.mes === mes && acerto?.fechado === true

  // Sincronia com o outro aparelho (rascunho do dia na nuvem + relatório salvo).
  const dataDocumento = id ? (registro?.data ?? null) : dia
  const sinc = useSincronia<ConteudoRelatorio>({
    chave: dataDocumento && !erroCarregar ? chaveRelatorioDoDia(dataDocumento, turno) : null,
    dataDocumento: dataDocumento ?? dia,
    tipo: DOC_RELATORIO,
    banco: adaptadorRelatorio({ manterConsumoFuncionarios: consumoTravado, turno }),
    conteudo: c,
    aplicar,
    registro: id ? registro : undefined,
    // Rascunhos do formato antigo só existiam no turno da manhã.
    legado: () => (turno === 'manha' ? legadoRelatorio(id, dataDocumento ?? dia) : null),
  })

  // Vales do dia: são sangrias (saem do caixa) e ficam na tabela de vales (acerto do mês).
  // Busca de novo ao voltar para a tela e de tempos em tempos: podem ser lançados no outro aparelho.
  const [valesDoDia, setValesDoDia] = useState<{ data: string; vales: Vale[]; erro?: string } | null>(null)
  const [versaoVales, setVersaoVales] = useState(0)
  useAtualizarAoVoltar(() => setVersaoVales((v) => v + 1), 20_000)
  useEffect(() => {
    if (!dataValida(data)) return
    let ativo = true
    listarValesDoDia(data, turno)
      .then((vales) => ativo && setValesDoDia({ data, vales }))
      .catch(
        (e) =>
          ativo &&
          setValesDoDia((atual) =>
            atual?.data === data && atual.vales.length > 0
              ? atual
              : { data, vales: SEM_VALES, erro: mensagemErro(e, 'Não consegui carregar os vales do dia.') },
          ),
      )
    return () => {
      ativo = false
    }
  }, [data, versaoVales, turno])
  const valesAtuais = valesDoDia?.data === data ? valesDoDia : null

  /** Lançou ou excluiu um vale: atualiza na hora (lista e total) e depois confere de novo com o banco. */
  const onValesMudou = useCallback(({ lancado, excluidoId }: { lancado?: Vale; excluidoId?: string }) => {
    setValesDoDia((atual) =>
      atual
        ? {
            ...atual,
            vales: [...atual.vales.filter((v) => v.id !== excluidoId && v.id !== lancado?.id), ...(lancado ? [lancado] : [])],
          }
        : atual,
    )
    setVersaoVales((v) => v + 1)
  }, [])

  /** Vales do dia na hora de gerar PDF/impressão (busca de novo para não perder nenhum). */
  async function valesParaPdf(doDia: string): Promise<Vale[]> {
    try {
      return await listarValesDoDia(doDia, turno)
    } catch {
      return valesAtuais?.vales ?? SEM_VALES
    }
  }

  return {
    c,
    mudar,
    turno,
    registro,
    /** Dia do documento que está aberto (null = ainda buscando). */
    dataDocumento,
    erroCarregar,
    pronto: !carregando && (Boolean(erroCarregar) || sinc.estado.pronto),
    sinc,
    jaSalvo: Boolean(sinc.estado.banco),
    pendente: sinc.estado.pendente,
    funcionarios,
    consumoTravado,
    /** null = ainda buscando. */
    vales: valesAtuais ? valesAtuais.vales : mes ? null : SEM_VALES,
    erroVales: valesAtuais?.erro,
    onValesMudou,
    valesParaPdf,
  }
}
