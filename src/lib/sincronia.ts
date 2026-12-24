import {
  assinaturaFoto,
  canonicoSemOrdem,
  ehReferenciaFoto,
  iguais,
  mesmoConteudo,
  resumoDoTexto,
  type OpcoesMescla,
  type ResultadoMescla,
} from './mesclagem'
import { ErroAmigavel } from './erros'

/**
 * Sincronia de um formulário (relatório ou fechamento de um dia) entre
 * aparelhos — por exemplo o PC lançando as sangrias enquanto o celular conta
 * o estoque e tira as fotos.
 *
 * Há duas coisas compartilhadas na nuvem:
 * - o registro salvo no banco (o que vale de verdade, com "versão" = updated_at);
 * - o rascunho do dia (tabela `rascunhos`): o que já foi preenchido e ainda não
 *   foi salvo, para o outro aparelho ver na hora. As fotos vão à parte (uma vez
 *   cada), o rascunho só leva a assinatura delas.
 *
 * Cada aparelho guarda a "base": a última versão compartilhada que ele viu.
 * Tudo que chega de fora é juntado com uma mesclagem de três vias
 * (base, o que está na tela, o que veio de fora), então um aparelho nunca
 * apaga o que o outro fez. Gravações são condicionais à versão (se alguém
 * gravou antes, junta de novo e tenta outra vez).
 *
 * Com a internet falhando, um envio pode chegar sem a resposta voltar. Para não
 * tomar o que é deste aparelho por mudança do outro (número apagado que volta,
 * linha corrigida que aparece duas vezes), cada rascunho leva a sua história: os
 * envios que já juntou e por quais conteúdos passou. E o que vai ser salvo vai
 * antes para o rascunho, para se reconhecer depois o registro que saiu dele.
 */

/** Registro salvo no banco (com as fotos). */
export interface RegistroBanco<C> {
  id: string
  /** updated_at do banco (muda a cada gravação). */
  versao: string
  data: string
  conteudo: C
}

/** O que o rascunho sabe do banco (fotos só como referência). */
export type RefBanco<C> = RegistroBanco<C>

export interface AlvoBanco {
  /** Registro conhecido (por id); null = procura pela data do documento. */
  id: string | null
  data: string
}

export type ResultadoGravacao<C> = RegistroBanco<C> | 'conflito' | 'excluido'

export interface AdaptadorBanco<C> {
  ler(alvo: AlvoBanco): Promise<RegistroBanco<C> | null>
  /** Só id e versão (consulta leve, para conferir se mudou). */
  versao(alvo: AlvoBanco): Promise<{ id: string; versao: string } | null>
  /**
   * Grava. esperado null = criar (devolve 'conflito' se o dia já tem registro);
   * senão atualiza só se a versão no banco ainda for a esperada.
   */
  gravar(conteudo: C, esperado: { id: string; versao: string } | null): Promise<ResultadoGravacao<C>>
}

export interface TipoDocumento<C> {
  vazio(data: string): C
  /** Completa campos que faltam (rascunhos antigos). */
  completar(c: unknown, data: string): C
  mesclar(base: C, meu: C, deles: C, opcoes?: OpcoesMescla): ResultadoMescla<C>
  /** Versão limpa (sem linhas vazias, textos aparados) para saber se há algo não salvo. */
  normalizar(c: C): C
  camposFoto: readonly (keyof C)[]
}

/** O que um rascunho já juntou: é assim que se reconhece o que já está dentro dele. */
export interface Historia {
  /** O último envio de cada aparelho (aparelho → versão). */
  envios: Record<string, string>
  /**
   * Por onde ele já passou desde o último salvamento que conhece (cada conteúdo, resumido, e as fotos que tinha): um
   * registro salvo a partir dele já está aqui dentro.
   */
  passou: { resumo: string; fotos: (string | null)[] }[]
}

/** Rascunho compartilhado na nuvem. */
export interface EnvelopeRascunho<C = unknown> {
  v: 2
  /** Identificador desta gravação (a próxima só grava se ainda for esta). */
  versao: string
  conteudo: C
  /** Versão do banco em que este rascunho se baseia (null = ainda não salvo). */
  banco: RefBanco<C> | null
  aparelho: string
  /** true = tem algo que ainda não foi salvo no banco. */
  pendente: boolean
  salvoEm: string
  historia?: Historia
}

/**
 * Envio que ficou sem resposta (a internet caiu no meio, ou o app foi fechado): pode ter chegado à
 * nuvem ou não. Se chegou, foi este aparelho que mandou, e não o outro.
 */
export interface EnvioSemResposta<C> {
  versao: string
  /** A versão que ele ia substituir (a nuvem só aceita enquanto ainda for ela). */
  esperado: string | null
  /** O que este aparelho sabia que estava na nuvem, e o que ele mandou (fotos só como referência). */
  base: C
  conteudo: C
}

/** Respostas: undefined = não deu para falar com a nuvem (sem internet ou erro passageiro): fica tudo como está. */
export interface ArmazemRemoto {
  ler(chave: string): Promise<EnvelopeRascunho | null | undefined>
  versao(chave: string): Promise<string | null | undefined>
  /**
   * esperado null = criar; senão só grava se a versão atual for a esperada.
   * false = alguém gravou antes; undefined = não deu agora (tenta de novo);
   * 'indisponivel' = não há rascunho na nuvem (tabela faltando/sem permissão).
   */
  gravar(chave: string, env: EnvelopeRascunho, esperado: string | null): Promise<boolean | undefined | 'indisponivel'>
  apagar(chave: string, esperado: string | null): Promise<boolean | undefined>
  lerFoto(assinatura: string): Promise<string | null | undefined>
  gravarFoto(assinatura: string, dataUrl: string): Promise<boolean>
  /** Foto que já foi para o banco: não precisa mais da cópia no rascunho. */
  apagarFoto(assinatura: string): Promise<void>
}

export interface ArmazemLocal {
  ler(chave: string): unknown
  /** false = não coube. */
  gravar(chave: string, valor: unknown): boolean
  apagar(chave: string): void
}

/** Rascunho guardado no próprio aparelho (vale mesmo sem internet ou se a aba fechar). */
export interface RascunhoLocal<C> {
  v: 2
  conteudo: C
  base: C | null
  versaoRascunho: string | null
  banco: RefBanco<C> | null
  pendente: boolean
  salvoEm: string
  historia?: Historia
  semResposta?: EnvioSemResposta<C>[]
}

/** Rascunho do formato antigo (antes da sincronia), achado para não perder nada. */
export interface RascunhoLegado<C> {
  conteudo: C
  salvoEm: string
  /** true = era alteração de um registro já salvo (o que estava nele vale por cima). */
  edicao: boolean
  /** true = veio da nuvem sem as fotos (mantém as fotos que já existem). */
  semFotos: boolean
}

export interface EstadoSincronia {
  /** Já mostrou o que tinha no aparelho (e começou a conferir a nuvem). */
  pronto: boolean
  /** Conseguiu falar com a nuvem na última tentativa. */
  online: boolean
  enviando: boolean
  /** Há algo na tela que ainda não está salvo no banco. */
  pendente: boolean
  /** Há algo neste aparelho que o outro ainda não vê (esperando ir para a nuvem). */
  aEnviar: boolean
  /** Registro salvo deste dia (se existe). */
  banco: { id: string; versao: string; data: string } | null
  /** Última conferência/envio bem-sucedido com a nuvem. */
  sincronizadoEm: number | null
  /** Ao abrir, havia alterações não salvas guardadas neste aparelho. */
  restaurado: { salvoEm: string } | null
  /** O que chegou do outro aparelho na última vez. */
  chegou: { campos: string[]; conflitos: string[]; em: number } | null
  /** O registro salvo foi excluído em outro aparelho. */
  excluido: boolean
}

export interface ResultadoSalvar<C> {
  registro: RegistroBanco<C>
  /** Partes que entraram do outro aparelho na hora de salvar. */
  juntou: string[]
  conflitos: string[]
}

export interface ConfigSincronizador<C> {
  chave: string
  dataDocumento: string
  aparelho: string
  tipo: TipoDocumento<C>
  banco: AdaptadorBanco<C>
  remoto: ArmazemRemoto
  local: ArmazemLocal
  /** Joga o conteúdo juntado de volta na tela. */
  aplicar: (c: C) => void
  aoMudar?: (e: EstadoSincronia) => void
  /** Procura rascunho do formato antigo guardado neste aparelho (só quando não há rascunho novo). */
  legado?: () => RascunhoLegado<C> | null
  /** Fotos já vistas neste aparelho (assinatura → foto). */
  fotos?: CacheFotos
  /** Hora (ms) para gravar quando foi salvo. */
  agora?: () => number
  /** Relógio contínuo (ms) para medir intervalos, como "parou de digitar" (não muda se acertarem a hora). */
  relogio?: () => number
  novoId?: () => string
  /** Não junta o que chegou enquanto a pessoa está digitando (ms desde a última edição). */
  ociosoMs?: number
  /** Espera depois da última edição antes de mandar o rascunho para a nuvem. */
  atrasoEnvioMs?: number
}

// ─── Fotos em memória (assinatura → data URL) ─────────────────

/** Fotos já vistas neste aparelho, para não baixar de novo. */
export class CacheFotos {
  private mapa = new Map<string, string>()
  private readonly limite: number
  constructor(limite = 16) {
    this.limite = limite
  }
  lembrar(dataUrl: string | null | undefined): void {
    if (!dataUrl || ehReferenciaFoto(dataUrl)) return
    const sig = assinaturaFoto(dataUrl)!
    this.mapa.delete(sig)
    this.mapa.set(sig, dataUrl)
    while (this.mapa.size > this.limite) this.mapa.delete(this.mapa.keys().next().value as string)
  }
  obter(sig: string): string | undefined {
    return this.mapa.get(sig)
  }
}

/** As fotos vistas neste aparelho (compartilhado entre as telas). */
export const fotosDoAparelho = new CacheFotos()

function idAleatorio(): string {
  const c = globalThis.crypto
  if (c?.randomUUID) return c.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

/** Falha de rede (sem internet, tempo esgotado) — diferente de um erro do banco. */
export function ehFalhaDeRede(e: unknown): boolean {
  if (!e) return false
  if (e instanceof TypeError) return true
  const err = e as { status?: number; message?: string; name?: string }
  if (err.status === 0) return true
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|aborterror|timeouterror|timed out/i.test(
    `${err.name ?? ''} ${err.message ?? ''}`,
  )
}

const ERRO_SEM_INTERNET = 'Sem conexão com a internet. Nada foi salvo — confira a conexão e tente de novo (o que você preencheu continua guardado neste aparelho).'

/** Quanto a história de um rascunho lembra (quem salva e quem confere estão sempre bem perto do fim dela). */
const MAX_PASSOU = 60

class SemInternet extends Error {}

/** O que está na nuvem num mesmo momento. */
interface NaNuvem<C> {
  env: EnvelopeRascunho<C> | null
  /** undefined = o registro salvo não mudou. */
  reg: RegistroBanco<C> | null | undefined
}

const mesmaVersao = (a: { id: string; versao: string } | null, b: { id: string; versao: string } | null) =>
  (a?.id ?? null) === (b?.id ?? null) && (a?.versao ?? null) === (b?.versao ?? null)

/** Motores de telas já fechadas que ainda estão terminando um envio ou um salvar (por aparelho e documento). */
const terminando = new Map<string, unknown>()
const idDoMotor = (cfg: { aparelho: string; chave: string }) => `${cfg.aparelho} ${cfg.chave}`

/**
 * O motor de um documento: continua o que ainda estava terminando, se a pessoa saiu da tela e já voltou, ou começa um
 * novo. (Com dois ao mesmo tempo, um veria o que o outro mandou como se fosse coisa do outro aparelho.)
 */
export function abrirSincronizador<C>(cfg: ConfigSincronizador<C>): Sincronizador<C> {
  const antigo = terminando.get(idDoMotor(cfg)) as Sincronizador<C> | undefined
  return antigo?.retomar(cfg) ? antigo : new Sincronizador(cfg)
}

export class Sincronizador<C> {
  private cfg: ConfigSincronizador<C>
  private readonly agora: () => number
  private readonly relogio: () => number
  private readonly novoId: () => string
  private readonly ociosoMs: number
  private readonly atrasoEnvioMs: number

  private conteudo: C
  private base: C
  private versaoRascunho: string | null = null
  private ultimoRascunho: EnvelopeRascunho<C> | null = null
  private semResposta: EnvioSemResposta<C>[] = []
  /** O que este aparelho já juntou (vai escrita em cada rascunho que ele manda). */
  private historia: Historia = { envios: {}, passou: [] }
  private banco: RefBanco<C> | null = null
  /** Rascunho que ficou para apagar depois de salvar (não deu na hora). */
  private apagarDepois: string | null = null
  /** Lido da nuvem e ainda não juntado (a pessoa estava digitando). */
  private guardado: NaNuvem<C> | null = null
  private editadoEm = Number.NEGATIVE_INFINITY
  /** Última vez que algo mudou (digitado aqui ou chegado do outro aparelho). */
  private atividadeEm = Number.NEGATIVE_INFINITY
  private fila: Promise<unknown> = Promise.resolve()
  private timerEnvio: ReturnType<typeof setTimeout> | null = null
  private encerrado = false
  /** Saiu da tela: nada mais mexe na tela (mesmo uma conferência que ainda estava no meio). */
  private desligado = false
  /** A pessoa voltou para a tela com este motor ainda trabalhando. */
  private voltou = false
  /** Hora escrita na cópia deste aparelho (null = não há): se for outra, outra tela mexeu nela. */
  private copiaDe: string | null = null
  /** A nuvem não aceita rascunhos (banco sem a tabela): segue só com o registro salvo. */
  private remotoIndisponivel = false
  /** O último envio ficou sem resposta: vai de novo assim que a nuvem responder (conferindo antes se ele chegou). */
  private envioFalhou = false
  private fotosEnviadas = new Set<string>()
  private readonly fotos: CacheFotos
  private estado: EstadoSincronia = {
    pronto: false,
    online: true,
    enviando: false,
    pendente: false,
    aEnviar: false,
    banco: null,
    sincronizadoEm: null,
    restaurado: null,
    chegou: null,
    excluido: false,
  }

  constructor(cfg: ConfigSincronizador<C>) {
    this.cfg = cfg
    this.agora = cfg.agora ?? (() => Date.now())
    this.relogio = cfg.relogio ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()))
    this.novoId = cfg.novoId ?? idAleatorio
    this.ociosoMs = cfg.ociosoMs ?? 1200
    this.atrasoEnvioMs = cfg.atrasoEnvioMs ?? 1500
    this.fotos = cfg.fotos ?? fotosDoAparelho
    this.conteudo = cfg.tipo.vazio(cfg.dataDocumento)
    this.base = cfg.tipo.vazio(cfg.dataDocumento)
  }

  // ─── API ───────────────────────────────────────────────────

  get estadoAtual(): EstadoSincronia {
    return this.estado
  }

  /** Conteúdo atual (com as fotos). */
  get conteudoAtual(): C {
    return this.conteudo
  }

  /**
   * Começa: mostra na hora o que este aparelho tinha guardado e depois junta
   * com o rascunho da nuvem e com o que está salvo no banco.
   * `registro` = o que a tela já buscou no banco (undefined = buscar aqui).
   */
  iniciar(registro?: RegistroBanco<C> | null): Promise<void> {
    return this.voltou ? this.reabrir() : this.executar(() => this.iniciarInterno(registro))
  }

  /** Cada mudança feita na tela. */
  editar(c: C): void {
    if (this.encerrado || !this.estado.pronto) return
    if (iguais(this.comparavel(c), this.comparavel(this.conteudo))) return
    this.conteudo = c
    this.editadoEm = this.relogio()
    this.atividadeEm = this.editadoEm
    this.salvarLocal()
    this.agendarEnvio()
  }

  /** Confere a nuvem e junta o que mudou (chamado de tempos em tempos e ao voltar para a tela). */
  puxar(): Promise<void> {
    return this.executar(async () => {
      try {
        await this.puxarInterno(false, false)
      } catch (e) {
        if (!(e instanceof SemInternet)) throw e
      }
    })
  }

  /** Confere a nuvem já, mesmo com a pessoa digitando (antes de gerar PDF/imprimir). */
  sincronizarAgora(): Promise<void> {
    return this.executar(async () => {
      try {
        await this.puxarInterno(true, true)
      } catch (e) {
        if (!(e instanceof SemInternet)) throw e
      }
    })
  }

  /** Manda já o que está pendente (ao sair da tela). */
  enviarAgora(): Promise<void> {
    this.cancelarEnvio()
    return this.executar(async () => {
      await this.empurrarInterno()
    })
  }

  /**
   * Salva no banco: junta antes com o que está na nuvem, grava só se ninguém
   * gravou no meio (senão junta de novo e tenta outra vez) e depois limpa o
   * rascunho compartilhado. `preparar` ajusta o conteúdo final (ex.: valores
   * que vêm do fechamento do dia).
   */
  salvar(preparar: (c: C) => C = (c) => c): Promise<ResultadoSalvar<C>> {
    this.cancelarEnvio()
    return this.executar(async () => {
      const juntou: string[] = []
      const conflitos: string[] = []
      const coletar = (m: ResultadoMescla<C>) => {
        for (const c of m.deFora) if (!juntou.includes(c)) juntou.push(c)
        for (const c of m.conflitos) if (!conflitos.includes(c)) conflitos.push(c)
      }
      let naoFoi = false
      for (let tentativa = 0; tentativa < 4; tentativa++) {
        try {
          await this.puxarInterno(true, true, coletar)
        } catch (e) {
          if (e instanceof SemInternet) throw new ErroAmigavel(ERRO_SEM_INTERNET)
          throw e
        }
        // O que vai ser salvo vai primeiro para o rascunho da nuvem (as fotos vão com o registro). É assim que se
        // reconhece depois o que já foi salvo, mesmo se a resposta se perder ou o app for fechado no meio.
        this.conteudo = preparar(this.conteudo)
        this.mostrar(this.conteudo)
        naoFoi = !(await this.empurrarInterno({ semFotos: true, coletar }))
        if (naoFoi) continue
        // (O que foi digitado enquanto ele ia fica para o próximo salvar.)
        const igualAoRascunho = this.remotoIndisponivel || !this.precisaEmpurrar(true)
        const paraSalvar = igualAoRascunho ? this.conteudo : this.comFotosDe(this.base, this.conteudo)
        const { conteudo, faltando } = await this.resolverFotos(paraSalvar, this.banco)
        if (faltando.length > 0) {
          throw new ErroAmigavel('Uma foto que veio do outro aparelho ainda está chegando. Espere uns segundos e toque em Salvar de novo.')
        }
        const enviado = preparar(conteudo)
        const esperado = this.banco ? { id: this.banco.id, versao: this.banco.versao } : null
        let r: ResultadoGravacao<C>
        try {
          r = await this.enviar(this.novoId(), this.paraRef(enviado), () => this.cfg.banco.gravar(enviado, esperado))
        } catch (e) {
          if (!ehFalhaDeRede(e)) throw e
          this.envioNaoFoi()
          throw new ErroAmigavel(ERRO_SEM_INTERNET)
        }
        if (r === 'conflito') continue
        if (r === 'excluido') {
          this.banco = null
          this.atualizarEstado({ excluido: true, banco: null })
          continue
        }
        this.lembrarFotos(r.conteudo)
        this.banco = this.refDe(r)
        this.base = this.estadoCompartilhado(this.ultimoRascunho, this.banco)
        this.semResposta = []
        // O que foi digitado enquanto salvava continua na tela (fica como alteração não salva).
        this.conteudo = this.cfg.tipo.mesclar(enviado, this.conteudo, r.conteudo).resultado
        this.mostrar(this.conteudo)
        this.atualizarEstado({ excluido: false, banco: this.resumoBanco(), restaurado: null })
        this.salvarLocal()
        await this.depoisDeSalvar(coletar)
        this.salvarLocal()
        this.marcarOnline()
        return { registro: r, juntou, conflitos }
      }
      throw new ErroAmigavel(
        naoFoi ? ERRO_SEM_INTERNET : 'O outro aparelho está salvando este mesmo dia agora. Espere uns segundos e toque em Salvar de novo.',
      )
    })
  }

  /** Joga fora o que não foi salvo (neste aparelho e na nuvem). */
  descartar(): Promise<void> {
    this.cancelarEnvio()
    this.encerrado = true
    this.desligado = true
    this.cfg.local.apagar(this.cfg.chave)
    return this.executar(async () => {
      await this.cfg.remoto.apagar(this.cfg.chave, null)
    })
  }

  /** Depois de excluir o registro: esquece os rascunhos dele. */
  esquecer(): void {
    this.cancelarEnvio()
    this.encerrado = true
    this.desligado = true
    this.cfg.local.apagar(this.cfg.chave)
    void this.cfg.remoto.apagar(this.cfg.chave, null)
  }

  /** Para tudo (saiu da tela). Manda antes o que estava esperando para ir para a nuvem. */
  encerrar(): void {
    this.desligado = true
    if (this.encerrado) return
    const tinhaEnvio = this.timerEnvio !== null
    this.cancelarEnvio()
    if (tinhaEnvio) void this.executar(() => this.empurrarInterno())
    const id = idDoMotor(this.cfg)
    terminando.set(id, this)
    void this.executar(async () => {
      if (!this.desligado) return // a pessoa já voltou
      this.encerrado = true
      if (terminando.get(id) === this) terminando.delete(id)
    })
  }

  /** Volta a servir a tela (`iniciar` mostra o que ele tem). false = já parou, ou a cópia deste aparelho não é mais a dele. */
  retomar({ banco, aplicar, aoMudar }: Pick<ConfigSincronizador<C>, 'banco' | 'aplicar' | 'aoMudar'>): boolean {
    if (this.encerrado || !this.desligado) return false
    terminando.delete(idDoMotor(this.cfg))
    const copia = this.cfg.local.ler(this.cfg.chave) as { salvoEm?: string } | null
    if (this.estado.pronto && (copia?.salvoEm ?? null) !== this.copiaDe) {
      this.encerrado = true
      return false
    }
    this.cfg = { ...this.cfg, banco, aplicar, aoMudar }
    this.desligado = false
    this.voltou = true
    // Até a tela nova mostrar o conteúdo, o formulário ainda vazio não conta como "apagou tudo".
    this.estado = { ...this.estado, pronto: false }
    return true
  }

  private async reabrir(): Promise<void> {
    this.voltou = false
    await Promise.resolve()
    if (this.desligado) return
    this.mostrar(this.conteudo)
    const pendente = this.calcularPendente()
    this.atualizarEstado({ pronto: true, pendente, chegou: null, restaurado: pendente && this.copiaDe ? { salvoEm: this.copiaDe } : null })
    await this.puxar()
  }

  /** Alguém mexeu (aqui ou no outro aparelho) nos últimos `ms` milissegundos. */
  ativo(ms: number): boolean {
    return this.relogio() - this.atividadeEm < ms
  }

  limparAviso(): void {
    this.atualizarEstado({ chegou: null })
  }

  // ─── Início ────────────────────────────────────────────────

  private async iniciarInterno(registro: RegistroBanco<C> | null | undefined): Promise<void> {
    const { tipo, dataDocumento } = this.cfg
    let local: RascunhoLocal<C> | null = null
    try {
      local = this.lerLocal()
    } catch {
      // Rascunho do aparelho estragado: segue sem ele (não trava a tela em "Carregando...").
      this.cfg.local.apagar(this.cfg.chave)
    }
    this.semResposta = local?.semResposta ?? []
    this.historia = local?.historia ?? this.historia
    this.envioFalhou = this.semResposta.length > 0
    // Só a cópia do que já estava salvo, e a tela já buscou o registro no banco: vale o do banco.
    if (local && registro && !local.pendente && mesmoConteudo(this.paraRef(local.conteudo), local.base ?? local.conteudo)) local = null
    let legado: RascunhoLegado<C> | null = null
    if (!local && this.cfg.legado) {
      try {
        legado = this.cfg.legado()
      } catch {
        legado = null
      }
    }

    if (registro) this.lembrarFotos(registro.conteudo)
    this.copiaDe = local?.salvoEm ?? null
    if (local) {
      this.conteudo = local.conteudo
      this.base = local.base ?? this.paraRef(local.conteudo)
      this.banco = local.banco
      this.versaoRascunho = local.versaoRascunho
    } else if (registro) {
      this.conteudo = registro.conteudo
      this.base = this.paraRef(registro.conteudo)
      this.banco = this.refDe(registro)
    }
    if (legado) this.conteudo = legado.semFotos && registro ? this.comFotosDe(legado.conteudo, registro.conteudo) : legado.conteudo
    const restaurado = local?.pendente ? { salvoEm: local.salvoEm } : legado ? { salvoEm: legado.salvoEm } : null

    this.mostrar(this.conteudo)
    this.atualizarEstado({ pronto: true, restaurado, banco: this.resumoBanco(), pendente: this.calcularPendente(), aEnviar: this.precisaEmpurrar() })
    // O rascunho antigo já foi apagado: guarda logo no formato novo (antes de qualquer espera pela internet).
    if (legado) this.salvarLocal()

    // Agora a nuvem: rascunho compartilhado + registro salvo.
    let env: EnvelopeRascunho<C> | null
    let reg: RegistroBanco<C> | null | undefined
    try {
      ;({ env, reg } = await this.lerTudo(registro))
    } catch (e) {
      if (!(e instanceof SemInternet)) throw e
      this.atualizarEstado({ online: false })
      return
    }
    const bancoRef = reg ? this.refDe(reg) : null
    // (Sem nada por salvar aqui, um dia excluído em outro aparelho é só um dia vazio.)
    if (this.banco && !bancoRef && this.calcularPendente()) this.atualizarEstado({ excluido: true })
    this.envioFalhou = false
    const deles = this.estadoCompartilhado(env, bancoRef)
    // Base da junção: a do rascunho deste aparelho; rascunho antigo de edição vale por cima do salvo;
    // sem rascunho, a tela começou do que estava salvo (ou vazia).
    const base = local ? (local.base ?? deles) : legado ? (legado.edicao ? deles : tipo.vazio(dataDocumento)) : this.base
    await this.juntar(base, deles, env, bancoRef, true)
    // Abrindo a tela sem nada pendente neste aparelho: o que veio da nuvem é só o carregamento
    // (ex.: o dia já tinha registro salvo), não "chegou do outro aparelho" — não mostra o aviso.
    if (!restaurado && this.estado.chegou) this.atualizarEstado({ chegou: null })
    await this.tirarSeJaSalvo()
    this.salvarLocal()
    this.marcarOnline()
    if (this.precisaEmpurrar()) this.agendarEnvio(0)
  }

  // ─── Puxar ─────────────────────────────────────────────────

  /**
   * Confere versões; se algo mudou, lê e junta.
   * completo = lê tudo sem conferir versão; ignorarOcioso = junta mesmo com a pessoa digitando.
   */
  private async puxarInterno(completo: boolean, ignorarOcioso: boolean, coletar?: (m: ResultadoMescla<C>) => void): Promise<void> {
    if (this.encerrado) return
    if (this.apagarDepois) await this.tentarApagarDepois()
    const lido = completo ? await this.lerTudo() : await this.lerSeMudou()
    if (!lido) {
      this.envioFalhou = false
      this.guardado = null
      await this.completarFotos()
      return
    }
    if (!ignorarOcioso && this.digitando()) {
      // Junta quando a pessoa parar de digitar (não troca o que está sendo digitado).
      this.guardado = lido
      return
    }
    this.envioFalhou = false
    this.guardado = null
    const { env, reg } = lido
    const bancoRef = reg === undefined ? this.banco : reg ? this.refDe(reg) : null
    if (this.banco && !bancoRef && !this.estado.excluido) this.atualizarEstado({ excluido: true })
    const deles = this.estadoCompartilhado(env, bancoRef)
    if (await this.juntar(this.base, deles, env, bancoRef, ignorarOcioso, coletar)) await this.tirarSeJaSalvo()
    this.salvarLocal()
    this.marcarOnline()
    if (this.precisaEmpurrar()) this.agendarEnvio()
  }

  // Quem salva grava no banco e só depois tira o rascunho. Por isso o registro é lido sempre depois do
  // rascunho: ao contrário, pareceria que sumiu tudo (rascunho já tirado e registro que ainda não apareceu).

  /** Lê o rascunho e o registro. `registro` = o que a tela já buscou (só lê de novo se mudou de lá para cá). */
  private async lerTudo(registro?: RegistroBanco<C> | null): Promise<NaNuvem<C>> {
    const alvo = this.alvo()
    for (let tentativa = 1; ; tentativa++) {
      const env = await this.lerRascunho()
      const reg = registro !== undefined && mesmaVersao(registro, await this.versaoBanco(alvo)) ? registro : await this.lerBanco(alvo)
      if (tentativa === 3 || (await this.doMesmoMomento(env, reg))) return { env, reg }
    }
  }

  /** Confere só as versões e lê o que mudou (null = nada mudou). */
  private async lerSeMudou(): Promise<NaNuvem<C> | null> {
    const alvo = this.alvo()
    for (let tentativa = 1; ; tentativa++) {
      const [vr, vb] = await Promise.all([this.cfg.remoto.versao(this.cfg.chave), this.versaoBanco(alvo)])
      if (vr === undefined) throw this.semInternet()
      this.marcarOnline()
      if (this.envioFalhou) this.agendarEnvio(0)
      const conhecido = [this.ultimoRascunho, this.guardado?.env].find((r) => r?.versao === vr)
      const mudouR = vr !== this.versaoRascunho
      if (!mudouR && mesmaVersao(vb, this.banco)) return null
      const env = vr === null ? null : (conhecido ?? (await this.lerRascunho()))
      const agora = mudouR ? await this.versaoBanco(alvo) : vb
      const g = this.guardado?.reg
      let reg: RegistroBanco<C> | null | undefined
      if (!mesmaVersao(agora, this.banco)) reg = g && mesmaVersao(agora, g) ? g : agora ? await this.lerBanco({ id: agora.id, data: alvo.data }) : null
      if (tentativa === 3 || (await this.doMesmoMomento(env, reg === undefined ? this.banco : reg))) return { env, reg }
    }
  }

  /** O rascunho não conhece este registro: se ele mudou enquanto o registro era lido, os dois não combinam. */
  private async doMesmoMomento(env: EnvelopeRascunho<C> | null, reg: { id: string; versao: string } | null): Promise<boolean> {
    if (!env || !reg || mesmaVersao(env.banco, reg)) return true
    const vr = await this.cfg.remoto.versao(this.cfg.chave)
    if (vr === undefined) throw this.semInternet()
    return vr === env.versao
  }

  /** O rascunho da nuvem já foi todo salvo e quem mandou não ficou sabendo (a resposta se perdeu): tira ele de lá. */
  private async tirarSeJaSalvo(): Promise<void> {
    const env = this.ultimoRascunho
    if (!env || mesmaVersao(env.banco, this.banco)) return
    if (!this.calcularPendente() && !this.precisaEmpurrar()) await this.tirarDaNuvem(env.versao)
  }

  /** Tudo salvo: tira o rascunho da nuvem. false = não é mais essa versão (o outro aparelho mandou mais coisa). */
  private async tirarDaNuvem(versao: string): Promise<boolean> {
    const apagou = await this.cfg.remoto.apagar(this.cfg.chave, versao)
    if (apagou === false) return false
    // (Não deu agora: tenta de novo na próxima conferência.)
    if (apagou === undefined) this.apagarDepois = versao
    this.base = this.baseSalva()
    this.versaoNaNuvem(null)
    return true
  }

  /** Junta `deles` com a tela usando `base` e passa a considerar `deles` a nova base. */
  private async juntar(
    base: C,
    deles: C,
    env: EnvelopeRascunho<C> | null,
    bancoRef: RefBanco<C> | null,
    ignorarOcioso: boolean,
    coletar?: (m: ResultadoMescla<C>) => void,
  ): Promise<boolean> {
    // Foto que ainda não deu para baixar fica como referência (a tela mostra "recebendo a foto")
    // e é baixada numa próxima conferência; a assinatura é a mesma, então não conta como mudança.
    const { conteudo: efetivo } = await this.resolverFotos(deles, bancoRef)
    // Enquanto baixava as fotos a pessoa voltou a digitar: junta na próxima conferência.
    if (!ignorarOcioso && this.digitando()) return false
    const m = this.cfg.tipo.mesclar(this.comOQueChegou(base, deles, env), this.conteudo, efetivo)
    coletar?.(m)
    this.base = this.paraRef(efetivo)
    this.banco = bancoRef
    this.versaoNaNuvem(env)
    const mudou = !iguais(this.comparavel(m.resultado), this.comparavel(this.conteudo))
    if (mudou) {
      this.conteudo = m.resultado
      this.mostrar(m.resultado)
      this.atividadeEm = this.relogio()
    }
    await this.completarFotos()
    // (Mudado nos dois: fica o daqui, então nada muda na tela, mas a pessoa precisa saber.)
    const avisar = (mudou && m.deFora.length > 0) || m.conflitos.length > 0
    this.atualizarEstado({
      banco: this.resumoBanco(),
      pendente: this.calcularPendente(),
      ...(avisar ? { chegou: this.avisoDeChegada(m) } : {}),
    })
    return true
  }

  /**
   * A base da junção, com os envios deste aparelho que chegaram à nuvem sem a resposta voltar. Sem isso eles
   * pareceriam mudança do outro aparelho: o número apagado voltaria e a linha corrigida ficaria repetida.
   */
  private comOQueChegou(base: C, deles: C, env: EnvelopeRascunho<C> | null): C {
    const { tipo } = this.cfg
    const meu = env?.historia?.envios[this.cfg.aparelho]
    const certo = this.semResposta.find((e) => e.versao === meu)
    for (const e of certo ? [certo] : this.semResposta) {
      const comEle = tipo.mesclar(e.base, e.conteudo, base, { idempotente: true }).resultado
      if (!certo) {
        // O outro aparelho já pode ter salvo com ele (e aí não há mais rascunho para dizer): se juntar o envio não
        // muda nada no que está lá, é porque ele já entrou.
        const { resultado } = tipo.mesclar(base, comEle, deles, { idempotente: true })
        if (!mesmoConteudo(tipo.normalizar(resultado), tipo.normalizar(deles))) continue
      }
      base = comEle
      // (Um mais novo ainda pode estar a caminho.)
      this.semResposta = this.semResposta.slice(this.semResposta.indexOf(e) + 1)
    }
    return base
  }

  /** O rascunho que está na nuvem agora (um envio que ia substituir outra versão não entra mais). */
  private versaoNaNuvem(env: EnvelopeRascunho<C> | null): void {
    this.versaoRascunho = env?.versao ?? null
    this.ultimoRascunho = env
    this.historia = {
      envios: { ...this.historia.envios, ...env?.historia?.envios },
      passou: env?.historia && mesmaVersao(env.banco, this.banco) ? env.historia.passou : [],
    }
    this.semResposta = this.semResposta.filter((e) => e.esperado === this.versaoRascunho)
  }

  private avisoDeChegada({ deFora, conflitos }: { deFora: string[]; conflitos: string[] }): EstadoSincronia['chegou'] {
    const antes = this.estado.chegou
    return {
      campos: deFora,
      // O que foi mudado nos dois continua avisado até a pessoa fechar, mesmo chegando mais coisa.
      conflitos: [...new Set([...(antes?.conflitos ?? []), ...conflitos])],
      // Sempre maior que o anterior: é assim que a tela sabe que é um aviso novo.
      em: Math.max(this.agora(), (antes?.em ?? 0) + 1),
    }
  }

  /**
   * O que está valendo na nuvem agora: o rascunho compartilhado (com o que
   * mudou no banco por fora aplicado por cima) ou, sem rascunho, o registro salvo.
   */
  private estadoCompartilhado(env: EnvelopeRascunho<C> | null, bancoRef: RefBanco<C> | null): C {
    const { tipo, dataDocumento } = this.cfg
    if (!env) return bancoRef ? bancoRef.conteudo : tipo.vazio(dataDocumento)
    if (!bancoRef || mesmaVersao(env.banco, bancoRef)) return env.conteudo
    const visto = env.banco?.id === bancoRef.id ? env.banco.conteudo : tipo.vazio(dataDocumento)
    const salvo = this.resumo(bancoRef.conteudo)
    const passou = [this.resumo(visto), ...(env.historia?.passou ?? [])].filter((p) => p.resumo === salvo.resumo)
    if (passou.length > 0) {
      // Salvo a partir deste mesmo rascunho: tudo já está nele. Só uma foto pode ter mudado direto no registro.
      const conhecida = (i: number) => passou.some((p) => p.fotos[i] === salvo.fotos[i])
      return this.comFotos(env.conteudo, (campo, i) => (conhecida(i) ? env : bancoRef).conteudo[campo])
    }
    // (O registro ainda pode ter vindo daqui: contagens iguais não são somadas duas vezes.)
    return tipo.mesclar(visto, env.conteudo, bancoRef.conteudo, { idempotente: true }).resultado
  }

  // ─── Empurrar ──────────────────────────────────────────────

  private agendarEnvio(atraso = this.atrasoEnvioMs): void {
    if (this.encerrado) return
    if (this.timerEnvio) clearTimeout(this.timerEnvio)
    this.timerEnvio = setTimeout(() => {
      this.timerEnvio = null
      void this.executar(() => this.empurrarInterno())
    }, atraso)
  }

  private cancelarEnvio(): void {
    if (this.timerEnvio) clearTimeout(this.timerEnvio)
    this.timerEnvio = null
  }

  /** Manda o que a nuvem ainda não tem (e avisa lá se este dia já foi salvo). false = ela não confirmou que recebeu. */
  private async empurrarInterno({ semFotos = false, coletar }: { semFotos?: boolean; coletar?: (m: ResultadoMescla<C>) => void } = {}): Promise<boolean> {
    for (let tentativa = 0; tentativa < 5 && !this.encerrado && !this.remotoIndisponivel; tentativa++) {
      const falta = () => this.precisaEmpurrar(semFotos) || (this.ultimoRascunho && !mesmaVersao(this.ultimoRascunho.banco, this.banco))
      if (!falta()) return true
      this.atualizarEstado({ enviando: true })
      try {
        if (this.semResposta.length > 0) {
          // O anterior ficou sem resposta: pode ter chegado, e o outro aparelho já pode até ter salvo com ele.
          await this.puxarInterno(false, true, coletar)
          if (!falta()) return true
        }
        const { env, fotoFalhou } = await this.montarEnvelope(semFotos)
        const ok = await this.enviar(env.versao, env.conteudo, () =>
          this.cfg.remoto.gravar(this.cfg.chave, env as EnvelopeRascunho, this.versaoRascunho),
        )
        if (ok === 'indisponivel') {
          // Sem rascunho na nuvem: o que foi digitado fica neste aparelho até salvar (a base não muda).
          this.remotoIndisponivel = true
          return true
        }
        if (ok === undefined) {
          this.envioNaoFoi()
          return false
        }
        this.envioFalhou = false
        if (ok) {
          this.versaoNaNuvem(env)
          this.base = env.conteudo
          this.salvarLocal()
          this.marcarOnline()
          if (fotoFalhou) this.agendarEnvio(10_000)
          return true
        }
        // Alguém gravou antes: junta o que chegou e tenta de novo.
        await this.puxarInterno(true, true, coletar)
      } catch (e) {
        if (e instanceof SemInternet) {
          this.envioNaoFoi()
          return false
        }
        throw e
      } finally {
        this.atualizarEstado({ enviando: false })
      }
    }
    return this.remotoIndisponivel
  }

  /** Faz um envio (do rascunho ou do registro) guardando antes o que vai nele: a resposta pode não voltar. */
  private async enviar<T>(versao: string, conteudo: C, fazer: () => Promise<T>): Promise<T> {
    const envio = { versao, esperado: this.versaoRascunho, base: this.base, conteudo }
    this.semResposta.push(envio)
    // Muito tempo sem internet: ficam as primeiras tentativas (quando ela caiu) e as últimas (quando está voltando).
    if (this.semResposta.length > 12) this.semResposta.splice(6, 1)
    this.salvarLocal()
    let respondeu = false
    try {
      const resposta = await fazer()
      respondeu = resposta !== undefined
      return resposta
    } catch (e) {
      respondeu = !ehFalhaDeRede(e) // (o banco recusou: também é resposta)
      throw e
    } finally {
      if (respondeu) this.semResposta = this.semResposta.filter((e) => e !== envio)
    }
  }

  /** Sem resposta da nuvem: tenta de novo daqui a pouco (ou antes, se ela responder a uma conferência). */
  private envioNaoFoi(): void {
    this.envioFalhou = true
    this.atualizarEstado({ online: false })
    this.agendarEnvio(10_000)
  }

  private async montarEnvelope(semFotos = false): Promise<{ env: EnvelopeRascunho<C>; fotoFalhou: boolean }> {
    const conteudo = this.paraRef(this.conteudo)
    let fotoFalhou = false
    for (const campo of this.cfg.tipo.camposFoto) {
      const valor = this.conteudo[campo] as unknown as string | null
      const sig = conteudo[campo] as unknown as string | null
      if (!valor || !sig || ehReferenciaFoto(valor) || this.fotoNoBanco(sig) || this.fotosEnviadas.has(sig)) continue
      if (!semFotos && (await this.cfg.remoto.gravarFoto(sig, valor))) this.fotosEnviadas.add(sig)
      else {
        // Sem a foto na nuvem o outro aparelho não teria como abrir: por enquanto vai a anterior.
        ;(conteudo as Record<keyof C, unknown>)[campo] = this.base[campo]
        fotoFalhou = true
      }
    }
    const versao = this.novoId()
    return {
      env: {
        v: 2,
        versao,
        conteudo,
        banco: this.banco,
        aparelho: this.cfg.aparelho,
        pendente: this.calcularPendente(),
        salvoEm: new Date(this.agora()).toISOString(),
        historia: {
          envios: { ...this.historia.envios, [this.cfg.aparelho]: versao },
          passou: [...this.historia.passou, this.resumo(conteudo)].slice(-MAX_PASSOU),
        },
      },
      fotoFalhou,
    }
  }

  // ─── Depois de salvar ──────────────────────────────────────

  private async depoisDeSalvar(coletar: (m: ResultadoMescla<C>) => void): Promise<void> {
    // As fotos salvas agora estão no banco: a cópia que ficava no rascunho pode sair.
    for (const sig of this.banco ? this.assinaturas(this.banco.conteudo) : []) {
      if (!sig) continue
      this.fotosEnviadas.delete(sig)
      void this.cfg.remoto.apagarFoto(sig)
    }
    if (this.versaoRascunho !== null && !(await this.tirarDaNuvem(this.versaoRascunho))) {
      // O outro aparelho mandou mais coisa no meio: junta com o que acabou de ser salvo e publica de novo.
      try {
        await this.puxarInterno(true, true, coletar)
        await this.empurrarInterno({ coletar })
      } catch (e) {
        if (!(e instanceof SemInternet)) throw e
      }
    }
  }

  private async tentarApagarDepois(): Promise<void> {
    const versao = this.apagarDepois
    if (!versao) return
    const r = await this.cfg.remoto.apagar(this.cfg.chave, versao)
    if (r !== undefined) this.apagarDepois = null
  }

  // ─── Leitura ───────────────────────────────────────────────

  private marcarOnline(): void {
    this.atualizarEstado({ online: true, sincronizadoEm: Math.floor(this.agora() / 60_000) * 60_000 })
  }

  private semInternet(): SemInternet {
    this.atualizarEstado({ online: false })
    return new SemInternet('sem internet')
  }

  private async lerRascunho(): Promise<EnvelopeRascunho<C> | null> {
    const env = await this.cfg.remoto.ler(this.cfg.chave)
    if (env === undefined) throw this.semInternet()
    if (!env) return null
    const banco = env.banco
      ? { ...env.banco, conteudo: this.cfg.tipo.completar(env.banco.conteudo, this.cfg.dataDocumento) }
      : null
    return { ...(env as EnvelopeRascunho<C>), conteudo: this.cfg.tipo.completar(env.conteudo, this.cfg.dataDocumento), banco }
  }

  private async lerBanco(alvo: AlvoBanco): Promise<RegistroBanco<C> | null> {
    try {
      const r = await this.cfg.banco.ler(alvo)
      if (r) this.lembrarFotos(r.conteudo)
      return r
    } catch (e) {
      throw ehFalhaDeRede(e) ? this.semInternet() : e
    }
  }

  private async versaoBanco(alvo: AlvoBanco): Promise<{ id: string; versao: string } | null> {
    try {
      return await this.cfg.banco.versao(alvo)
    } catch (e) {
      throw ehFalhaDeRede(e) ? this.semInternet() : e
    }
  }

  private alvo(): AlvoBanco {
    return { id: this.banco?.id ?? null, data: this.cfg.dataDocumento }
  }

  /** Baixa as fotos que ainda estão só como referência na tela. */
  private async completarFotos(): Promise<void> {
    if (!this.cfg.tipo.camposFoto.some((f) => ehReferenciaFoto(this.conteudo[f] as unknown as string | null))) return
    const antes = this.conteudo
    const { conteudo, faltando } = await this.resolverFotos(antes, this.banco)
    if (faltando.length === this.cfg.tipo.camposFoto.filter((f) => ehReferenciaFoto(antes[f] as unknown as string | null)).length) return
    // Só troca as fotos (a pessoa pode ter digitado enquanto baixava).
    const novo = { ...this.conteudo }
    for (const f of this.cfg.tipo.camposFoto) {
      if (ehReferenciaFoto(novo[f] as unknown as string | null) && novo[f] === antes[f]) (novo as Record<keyof C, unknown>)[f] = conteudo[f]
    }
    this.conteudo = novo
    this.mostrar(novo)
    this.salvarLocal()
  }

  /** Troca referências de foto pelas fotos (memória → nuvem → banco). */
  private async resolverFotos(c: C, bancoRef: RefBanco<C> | null): Promise<{ conteudo: C; faltando: (keyof C)[] }> {
    const saida = { ...c }
    const faltando: (keyof C)[] = []
    for (const campo of this.cfg.tipo.camposFoto) {
      const v = c[campo] as unknown as string | null
      if (!ehReferenciaFoto(v)) continue
      const naTela = this.conteudo[campo] as unknown as string | null
      let foto = this.fotos.obter(v) ?? (naTela && !ehReferenciaFoto(naTela) && assinaturaFoto(naTela) === v ? naTela : undefined)
      if (!foto) {
        const daNuvem = await this.cfg.remoto.lerFoto(v)
        if (daNuvem) {
          this.fotos.lembrar(daNuvem)
          foto = daNuvem
        }
      }
      if (!foto && bancoRef && this.fotoDe(bancoRef.conteudo, v)) {
        const reg = await this.cfg.banco.ler({ id: bancoRef.id, data: bancoRef.data }).catch(() => null)
        if (reg) this.lembrarFotos(reg.conteudo)
        foto = this.fotos.obter(v)
      }
      if (foto) (saida as Record<keyof C, unknown>)[campo] = foto
      else faltando.push(campo)
    }
    return { conteudo: saida, faltando }
  }

  // ─── Utilidades ────────────────────────────────────────────

  private executar<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.fila.then(fn, fn)
    this.fila = p.catch(() => undefined)
    return p
  }

  private digitando(): boolean {
    return this.relogio() - this.editadoEm < this.ociosoMs
  }

  /** Conteúdo com as fotos trocadas pela assinatura (para comparar e guardar na nuvem). */
  private paraRef(c: C): C {
    const saida = { ...c }
    for (const campo of this.cfg.tipo.camposFoto) {
      const v = c[campo] as unknown as string | null
      if (v && !ehReferenciaFoto(v)) this.fotos.lembrar(v)
      ;(saida as Record<keyof C, unknown>)[campo] = assinaturaFoto(v)
    }
    return saida
  }

  private comparavel(c: C): C {
    return this.paraRef(c)
  }

  /** O conteúdo como ele fica salvo, resumido (as fotos à parte), para reconhecer o mesmo conteúdo mais tarde. */
  private resumo(c: C): Historia['passou'][number] {
    const { tipo, dataDocumento } = this.cfg
    const semFotos = tipo.normalizar(this.comFotosDe(c, tipo.vazio(dataDocumento)))
    return { resumo: resumoDoTexto(canonicoSemOrdem(semFotos)), fotos: this.assinaturas(c) }
  }

  private comFotos(c: C, foto: (campo: keyof C, i: number) => unknown): C {
    const saida = { ...c }
    this.cfg.tipo.camposFoto.forEach((campo, i) => ((saida as Record<keyof C, unknown>)[campo] = foto(campo, i)))
    return saida
  }

  private comFotosDe(c: C, de: C): C {
    return this.comFotos(c, (campo) => de[campo])
  }

  /** Assinatura de cada foto (null = sem foto). */
  private assinaturas(c: C): (string | null)[] {
    return this.cfg.tipo.camposFoto.map((campo) => assinaturaFoto(c[campo] as unknown as string | null))
  }

  private fotoDe(c: C, sig: string): boolean {
    return this.assinaturas(c).includes(sig)
  }

  private fotoNoBanco(sig: string): boolean {
    return Boolean(this.banco && this.fotoDe(this.banco.conteudo, sig))
  }

  private lembrarFotos(c: C): void {
    for (const campo of this.cfg.tipo.camposFoto) this.fotos.lembrar(c[campo] as unknown as string | null)
  }

  private refDe(r: RegistroBanco<C>): RefBanco<C> {
    return { id: r.id, versao: r.versao, data: r.data, conteudo: this.paraRef(r.conteudo) }
  }

  /** Sem rascunho na nuvem, o que vale lá é o registro salvo (ou nada, se este dia ainda não foi salvo). */
  private baseSalva(): C {
    return this.banco ? this.banco.conteudo : this.cfg.tipo.vazio(this.cfg.dataDocumento)
  }

  private resumoBanco(): EstadoSincronia['banco'] {
    return this.banco ? { id: this.banco.id, versao: this.banco.versao, data: this.banco.data } : null
  }

  private calcularPendente(): boolean {
    const { tipo, dataDocumento } = this.cfg
    const salvo = this.banco ? this.banco.conteudo : tipo.vazio(dataDocumento)
    return !mesmoConteudo(tipo.normalizar(this.paraRef(this.conteudo)), tipo.normalizar(salvo))
  }

  private precisaEmpurrar(semFotos = false): boolean {
    const meu = this.paraRef(this.conteudo)
    return !mesmoConteudo(semFotos ? this.comFotosDe(meu, this.base) : meu, this.base)
  }

  private lerLocal(): RascunhoLocal<C> | null {
    const bruto = this.cfg.local.ler(this.cfg.chave) as Partial<RascunhoLocal<C>> | null
    if (!bruto || bruto.v !== 2 || !bruto.conteudo) return null
    const { tipo, dataDocumento } = this.cfg
    return {
      v: 2,
      conteudo: tipo.completar(bruto.conteudo, dataDocumento),
      base: bruto.base ? tipo.completar(bruto.base, dataDocumento) : null,
      versaoRascunho: bruto.versaoRascunho ?? null,
      banco: bruto.banco ? { ...bruto.banco, conteudo: tipo.completar(bruto.banco.conteudo, dataDocumento) } : null,
      pendente: Boolean(bruto.pendente),
      salvoEm: bruto.salvoEm ?? new Date(this.agora()).toISOString(),
      historia: bruto.historia,
      semResposta: (bruto.semResposta ?? []).map((e) => ({
        ...e,
        base: tipo.completar(e.base, dataDocumento),
        conteudo: tipo.completar(e.conteudo, dataDocumento),
      })),
    }
  }

  /** Guarda no aparelho e atualiza o que ainda falta salvar e o que falta mandar para o outro. */
  private salvarLocal(): void {
    if (this.encerrado) return
    const pendente = this.calcularPendente()
    const aEnviar = this.precisaEmpurrar()
    this.atualizarEstado({ pendente, aEnviar })
    const emDia = !pendente && !aEnviar
    if (emDia && !this.banco && this.semResposta.length === 0) {
      // Nada preenchido neste dia.
      this.cfg.local.apagar(this.cfg.chave)
      this.copiaDe = null
      return
    }
    this.copiaDe = new Date(this.agora()).toISOString()
    const rascunho: RascunhoLocal<C> = {
      v: 2,
      // Já salvo: fica só uma cópia leve (sem as fotos), para o dia abrir preenchido mesmo sem internet.
      conteudo: emDia ? this.paraRef(this.conteudo) : this.conteudo,
      base: this.base,
      versaoRascunho: this.versaoRascunho,
      banco: this.banco,
      pendente,
      salvoEm: this.copiaDe,
      historia: this.historia,
      ...(this.semResposta.length > 0 ? { semResposta: this.semResposta } : {}),
    }
    if (!this.cfg.local.gravar(this.cfg.chave, rascunho)) {
      // Sem espaço no aparelho: guarda sem as fotos para não perder o resto.
      this.cfg.local.gravar(this.cfg.chave, { ...rascunho, conteudo: this.paraRef(this.conteudo) })
    }
  }

  /** Põe na tela (a não ser que a pessoa já tenha saído dela). */
  private mostrar(c: C): void {
    if (!this.desligado) this.cfg.aplicar(c)
  }

  private atualizarEstado(mudanca: Partial<EstadoSincronia>): void {
    let mudou = false
    for (const k of Object.keys(mudanca) as (keyof EstadoSincronia)[]) {
      if (!iguais(this.estado[k], mudanca[k])) mudou = true
    }
    if (!mudou) return
    this.estado = { ...this.estado, ...mudanca }
    if (!this.desligado) this.cfg.aoMudar?.(this.estado)
  }
}

/**
 * Formulário novo cuja data foi trocada antes de salvar: leva o que foi
 * preenchido para o rascunho do outro dia (juntando com o que já houver lá).
 */
export function levarParaOutroDia<C extends { data: string }>(
  local: ArmazemLocal,
  tipo: TipoDocumento<C>,
  chaveNova: string,
  dataNova: string,
  conteudo: C,
  agora: Date = new Date(),
): void {
  const movido = { ...conteudo, data: dataNova }
  const existente = local.ler(chaveNova) as Partial<RascunhoLocal<C>> | null
  const salvoEm = agora.toISOString()
  // (A cópia de um dia que já foi salvo não é rascunho: fica de fora.)
  if (existente && existente.v === 2 && existente.conteudo && existente.pendente) {
    const atual = tipo.completar(existente.conteudo, dataNova)
    const junto = tipo.mesclar(tipo.vazio(dataNova), atual, movido).resultado
    local.gravar(chaveNova, { ...existente, conteudo: junto, pendente: true, salvoEm })
    return
  }
  const rascunho: RascunhoLocal<C> = {
    v: 2,
    conteudo: movido,
    base: tipo.vazio(dataNova),
    versaoRascunho: null,
    banco: null,
    pendente: true,
    salvoEm,
  }
  local.gravar(chaveNova, rascunho)
}

