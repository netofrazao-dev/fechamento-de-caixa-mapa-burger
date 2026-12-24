import { useCallback, useEffect, useMemo, useState } from 'react'
import { calcularResultado } from './calculations'
import { somarDias } from './datas'
import { chaveFechamentoDoDia, DOC_FECHAMENTO } from './documentos'
import { mensagemErro } from './erros'
import { adaptadorFechamento, buscarRegistroFechamento, listarFechamentos } from './fechamentoService'
import { completarFechamento, FECHAMENTO_VAZIO, type ConteudoFechamento } from './mesclagem'
import { legadoFechamento } from './rascunhosLegados'
import type { RegistroBanco } from './sincronia'
import { useSincronia } from './useSincronia'
import { dataValida } from './vales'
import type { Fechamento, Turno } from '../types/fechamento'

interface Opcoes {
  /** Edição de um fechamento salvo. Sem id: o fechamento do dia (novo ou já salvo). */
  id?: string
  dia: string
  turno: Turno
}

export type FormFechamento = ReturnType<typeof useFormFechamento>

/**
 * O fechamento que está sendo preenchido: o conteúdo da tela, ligado à sincronia (rascunho guardado
 * sozinho, outro aparelho, versão salva), com o resultado e as noites anteriores para comparar.
 */
export function useFormFechamento({ id, dia, turno: turnoDoLink }: Opcoes) {
  const [c, setC] = useState<ConteudoFechamento>(() => FECHAMENTO_VAZIO(dia))
  const mudar = useCallback((m: Partial<ConteudoFechamento>) => setC((atual) => ({ ...atual, ...m })), [])
  const aplicar = useCallback((x: ConteudoFechamento) => setC(completarFechamento(x)), [])

  // Editando: o dia e o turno são os do fechamento salvo.
  const [turno, setTurno] = useState<Turno>(turnoDoLink)
  const [registro, setRegistro] = useState<RegistroBanco<ConteudoFechamento> | null>(null)
  const [carregando, setCarregando] = useState(Boolean(id))
  const [erroCarregar, setErroCarregar] = useState<string | null>(null)
  useEffect(() => {
    if (!id) return
    let ativo = true
    buscarRegistroFechamento(id)
      .then(({ fechamento, registro: r }) => {
        if (!ativo) return
        setTurno(fechamento.turno)
        setRegistro(r)
      })
      .catch((e) => ativo && setErroCarregar(mensagemErro(e, 'Não consegui carregar o fechamento.')))
      .finally(() => ativo && setCarregando(false))
    return () => {
      ativo = false
    }
  }, [id])

  // Sincronia com o outro aparelho (rascunho do dia na nuvem + fechamento salvo).
  const dataDocumento = id ? (registro?.data ?? null) : dia
  const sinc = useSincronia<ConteudoFechamento>({
    chave: dataDocumento && !erroCarregar && !carregando ? chaveFechamentoDoDia(dataDocumento, turno) : null,
    dataDocumento: dataDocumento ?? dia,
    tipo: DOC_FECHAMENTO,
    banco: adaptadorFechamento(turno),
    conteudo: c,
    aplicar,
    registro: id ? registro : undefined,
    // Rascunhos do formato antigo só existiam no turno da manhã.
    legado: () => (turno === 'manha' ? legadoFechamento(id, dataDocumento ?? dia) : null),
  })

  // Últimos 45 dias antes da data: para perceber valor digitado fora do normal (ex.: 15050 em vez de 150,50).
  const { data } = c
  const [historico, setHistorico] = useState<{ data: string; dias: Fechamento[] } | null>(null)
  useEffect(() => {
    if (!dataValida(data)) return
    let ativo = true
    listarFechamentos({ dataInicio: somarDias(data, -45), dataFim: somarDias(data, -1) })
      // Compara com o mesmo turno (a noite vende diferente da manhã).
      .then((dias) => ativo && setHistorico({ data, dias: dias.filter((f) => f.turno === turno) }))
      .catch(() => {
        // sem histórico (sem internet): só não compara
      })
    return () => {
      ativo = false
    }
  }, [data, turno])

  const { lc, brendi, totalLCSistema, ajuste } = c
  const resultado = useMemo(() => calcularResultado({ lc, brendi, totalLCSistema, ajuste }), [lc, brendi, totalLCSistema, ajuste])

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
    resultado,
    /** Dias anteriores do mesmo turno (vazio enquanto busca ou sem internet). */
    recentes: historico?.data === data ? historico.dias : SEM_DIAS,
  }
}

const SEM_DIAS: Fechamento[] = []
