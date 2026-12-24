import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  abrirSincronizador,
  CacheFotos,
  levarParaOutroDia,
  Sincronizador,
  type AdaptadorBanco,
  type AlvoBanco,
  type ArmazemLocal,
  type ArmazemRemoto,
  type ConfigSincronizador,
  type EnvelopeRascunho,
  type RegistroBanco,
  type ResultadoGravacao,
} from './sincronia'
import { DOC_RELATORIO } from './documentos'
import { assinaturaFoto, canonico, RELATORIO_VAZIO, type ConteudoRelatorio } from './mesclagem'

const DIA = '2026-11-07'
const CHAVE = `mapa-burger-rascunho-relatorio-do-dia-${DIA}`
const copia = <T,>(x: T): T => (x === undefined ? x : structuredClone(x))
const foto = (n: number) => `data:image/jpeg;base64,${'Q'.repeat(300 + n)}${n}`
const sangria = (valor: number, motivo: string) => ({ valor, motivo, tipo: 'compra' as const })

/** Tabela `rascunhos` de mentira (com gravação condicional, como a de verdade). */
class NuvemFalsa implements ArmazemRemoto {
  linhas = new Map<string, EnvelopeRascunho>()
  fotos = new Map<string, string>()
  offline = false
  /** Banco sem a tabela de rascunhos (ou sem permissão). */
  semTabela = false
  /** Não aceita gravar rascunho (mas lê o que já está lá). */
  recusa = false
  /** A próxima gravação chega, mas a internet cai antes da resposta. */
  perderResposta = false
  /** As gravações chegam, mas a resposta só volta quando isto terminar. */
  segurarResposta: Promise<void> | null = null
  /** Gravações presas no caminho: só chegam quando forem chamadas, e ninguém mais espera a resposta. */
  presas: (() => Promise<unknown>)[] | null = null
  gravacoes = 0
  async ler(chave: string) {
    if (this.offline) return undefined
    if (this.semTabela) return null
    return copia(this.linhas.get(chave) ?? null)
  }
  async versao(chave: string) {
    if (this.offline) return undefined
    if (this.semTabela) return null
    return this.linhas.get(chave)?.versao ?? null
  }
  async gravar(chave: string, env: EnvelopeRascunho, esperado: string | null): ReturnType<ArmazemRemoto['gravar']> {
    if (this.presas) {
      this.presas.push(() => this.gravar(chave, env, esperado))
      return new Promise(() => {})
    }
    if (this.offline) return undefined
    if (this.semTabela || this.recusa) return 'indisponivel' as const
    const atual = this.linhas.get(chave)
    if (esperado === null ? atual : atual?.versao !== esperado) return false
    this.linhas.set(chave, copia(env))
    this.gravacoes++
    if (this.perderResposta) {
      this.perderResposta = false
      return undefined
    }
    await this.segurarResposta
    return true
  }
  async apagar(chave: string, esperado: string | null) {
    if (this.offline) return undefined
    const atual = this.linhas.get(chave)
    if (esperado !== null && atual?.versao !== esperado) return false
    this.linhas.delete(chave)
    return true
  }
  async lerFoto(sig: string) {
    if (this.offline) return undefined
    return this.fotos.get(sig) ?? null
  }
  async gravarFoto(sig: string, dataUrl: string) {
    if (this.offline) return false
    this.fotos.set(sig, dataUrl)
    return true
  }
  async apagarFoto(sig: string) {
    this.fotos.delete(sig)
  }
}

/** Tabela `relatorios` de mentira: um por dia, versão muda a cada gravação. */
class BancoFalso implements AdaptadorBanco<ConteudoRelatorio> {
  registros = new Map<string, RegistroBanco<ConteudoRelatorio>>()
  private seq = 0
  /** Roda antes de gravar (para simular o outro aparelho gravando no meio). */
  antesDeGravar: (() => void | Promise<void>) | null = null
  /** Roda depois de gravar, antes de quem gravou ficar sabendo. */
  depoisDeGravar: (() => void | Promise<void>) | null = null
  private achar(alvo: AlvoBanco) {
    return alvo.id ? this.registros.get(alvo.id) : [...this.registros.values()].find((r) => r.data === alvo.data)
  }
  async ler(alvo: AlvoBanco) {
    return copia(this.achar(alvo) ?? null)
  }
  async versao(alvo: AlvoBanco) {
    const r = this.achar(alvo)
    return r ? { id: r.id, versao: r.versao } : null
  }
  gravarDireto(conteudo: ConteudoRelatorio, id = 'r1'): RegistroBanco<ConteudoRelatorio> {
    const r = { id, versao: `v${++this.seq}`, data: conteudo.data, conteudo: copia(DOC_RELATORIO.normalizar(conteudo)) }
    this.registros.set(id, r)
    return copia(r)
  }
  async gravar(conteudo: ConteudoRelatorio, esperado: { id: string; versao: string } | null): Promise<ResultadoGravacao<ConteudoRelatorio>> {
    const { antesDeGravar, depoisDeGravar } = this
    this.antesDeGravar = this.depoisDeGravar = null
    await antesDeGravar?.()
    const r = this.conferirEGravar(conteudo, esperado)
    await depoisDeGravar?.()
    return r
  }
  private conferirEGravar(conteudo: ConteudoRelatorio, esperado: { id: string; versao: string } | null): ResultadoGravacao<ConteudoRelatorio> {
    if (!esperado) {
      if ([...this.registros.values()].some((r) => r.data === conteudo.data)) return 'conflito'
      return this.gravarDireto(conteudo, `r${this.registros.size + 1}`)
    }
    const atual = this.registros.get(esperado.id)
    if (!atual) return 'excluido'
    if (atual.versao !== esperado.versao) return 'conflito'
    return this.gravarDireto(conteudo, esperado.id)
  }
}

class LocalFalso implements ArmazemLocal {
  dados = new Map<string, string>()
  ler(chave: string) {
    const v = this.dados.get(chave)
    return v ? JSON.parse(v) : null
  }
  gravar(chave: string, valor: unknown) {
    this.dados.set(chave, JSON.stringify(valor))
    return true
  }
  apagar(chave: string) {
    this.dados.delete(chave)
  }
}

function aparelho(
  nome: string,
  nuvem: NuvemFalsa,
  banco: BancoFalso,
  local = new LocalFalso(),
  abrir = (cfg: ConfigSincronizador<ConteudoRelatorio>) => new Sincronizador(cfg),
) {
  const tela = { conteudo: RELATORIO_VAZIO(DIA) }
  const motor = abrir({
    chave: CHAVE,
    dataDocumento: DIA,
    aparelho: nome,
    tipo: DOC_RELATORIO,
    banco,
    remoto: nuvem,
    local,
    aplicar: (c) => {
      tela.conteudo = c
    },
    fotos: new CacheFotos(), // cada aparelho com a sua memória
    ociosoMs: 0,
  })
  return {
    tela,
    local,
    motor,
    editar(mudar: (c: ConteudoRelatorio) => Partial<ConteudoRelatorio>) {
      tela.conteudo = { ...tela.conteudo, ...mudar(tela.conteudo) }
      motor.editar(tela.conteudo)
    },
  }
}

describe('sincronia entre PC e celular', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('relatório novo: o que o PC preenche aparece no celular e as fotos/estoque do celular aparecem no PC', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    await pc.motor.iniciar()
    pc.editar(() => ({ sangrias: [sangria(12.5, 'pão')], funcionariosQueComeram: ['Neto'] }))
    await pc.motor.enviarAgora()

    const cel = aparelho('celular', nuvem, banco)
    await cel.motor.iniciar()
    expect(cel.tela.conteudo.sangrias).toEqual([sangria(12.5, 'pão')])
    expect(cel.tela.conteudo.funcionariosQueComeram).toEqual(['Neto'])

    cel.editar(() => ({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 12 }] }, imagem1: foto(1) }))
    await cel.motor.enviarAgora()
    // a foto vai à parte (uma vez); o rascunho leva só a assinatura
    expect(nuvem.fotos.get(assinaturaFoto(foto(1))!)).toBe(foto(1))
    expect(nuvem.linhas.get(CHAVE)!.conteudo).toMatchObject({ imagem1: assinaturaFoto(foto(1)) })

    await pc.motor.puxar()
    expect(pc.tela.conteudo.estoqueQuente.itens).toEqual([{ produto: 'Coca KS', quantidade: 12 }])
    expect(pc.tela.conteudo.imagem1).toBe(foto(1))
    expect(pc.motor.estadoAtual.chegou?.campos).toEqual(['Estoque', 'Print 1'])
    expect(pc.motor.estadoAtual.pendente).toBe(true) // ainda não foi salvo no banco
  })

  it('abrir a tela de um dia que já tem registro salvo não mostra "chegou do outro aparelho"', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    banco.gravarDireto({ ...RELATORIO_VAZIO(DIA), sangrias: [sangria(12.5, 'pão')] })
    const cel = aparelho('celular', nuvem, banco)
    await cel.motor.iniciar()
    expect(cel.tela.conteudo.sangrias).toEqual([sangria(12.5, 'pão')]) // carregou o salvo
    expect(cel.motor.estadoAtual.chegou).toBeNull()

    // depois de aberta, o que o outro aparelho manda continua avisando
    const pc = aparelho('pc', nuvem, banco)
    await pc.motor.iniciar()
    pc.editar((c) => ({ sangrias: [...c.sangrias, sangria(30, 'gás')] }))
    await pc.motor.enviarAgora()
    await cel.motor.puxar()
    expect(cel.motor.estadoAtual.chegou?.campos).toEqual(['Sangrias'])
  })

  it('os dois mexendo ao mesmo tempo: quem manda depois junta e ninguém perde nada', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar()
    await cel.motor.iniciar()

    pc.editar(() => ({ sangrias: [sangria(30, 'gás')] }))
    cel.editar(() => ({ estoqueQuente: { itens: [{ produto: 'Sprite 350ml', quantidade: 4 }] }, estragou: ['2 pães'] }))
    await pc.motor.enviarAgora()
    await cel.motor.enviarAgora() // a versão mudou no meio: junta e manda de novo
    await pc.motor.puxar()

    for (const a of [pc, cel]) {
      expect(a.tela.conteudo.sangrias).toEqual([sangria(30, 'gás')])
      expect(a.tela.conteudo.estragou).toEqual(['2 pães'])
      expect(a.tela.conteudo.estoqueQuente.itens).toEqual([{ produto: 'Sprite 350ml', quantidade: 4 }])
    }
    expect(canonico(pc.tela.conteudo)).toBe(canonico(cel.tela.conteudo))
  })

  it('celular salva primeiro; o PC continua com o que não salvou e, ao salvar, junta sem duplicar', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    await pc.motor.iniciar()
    pc.editar(() => ({ sangrias: [sangria(12.5, 'pão')] }))
    await pc.motor.enviarAgora()
    const cel = aparelho('celular', nuvem, banco)
    await cel.motor.iniciar()
    cel.editar(() => ({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 9 }] }, imagem2: foto(2) }))
    // o PC continua lançando e ainda não mandou para a nuvem
    pc.editar((c) => ({ sangrias: [...c.sangrias, sangria(80, 'carne')] }))

    const salvo = await cel.motor.salvar()
    expect(salvo.registro.conteudo.sangrias).toEqual([sangria(12.5, 'pão')])
    expect(nuvem.linhas.has(CHAVE)).toBe(false) // rascunho compartilhado limpo
    expect(nuvem.fotos.size).toBe(0) // foto já está no banco

    await pc.motor.puxar()
    expect(pc.motor.estadoAtual.banco?.id).toBe(salvo.registro.id)
    expect(pc.tela.conteudo.sangrias).toEqual([sangria(12.5, 'pão'), sangria(80, 'carne')])
    expect(pc.tela.conteudo.imagem2).toBe(foto(2))
    expect(pc.motor.estadoAtual.pendente).toBe(true)

    await pc.motor.salvar()
    const r = banco.registros.get(salvo.registro.id)!
    expect(r.conteudo.sangrias).toEqual([sangria(12.5, 'pão'), sangria(80, 'carne')])
    expect(r.conteudo.estoqueQuente.itens).toEqual([{ produto: 'Coca KS', quantidade: 9 }])
    expect(r.conteudo.imagem2).toBe(foto(2))
    expect(banco.registros.size).toBe(1)
    expect(pc.motor.estadoAtual.pendente).toBe(false)
  })

  it('relatório salvo aberto nos dois: o PC salva com a tela antiga e não apaga o estoque e a foto salvos no celular', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const inicial = banco.gravarDireto({ ...RELATORIO_VAZIO(DIA), sangrias: [sangria(10, 'gelo')] })
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar(copia(inicial))
    await cel.motor.iniciar(copia(inicial))

    cel.editar(() => ({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 7 }] }, imagem1: foto(3) }))
    await cel.motor.salvar()
    pc.editar((c) => ({ sangrias: [...c.sangrias, sangria(25, 'troco')] }))
    await pc.motor.salvar()

    const r = banco.registros.get(inicial.id)!
    expect(r.conteudo.sangrias).toEqual([sangria(10, 'gelo'), sangria(25, 'troco')])
    expect(r.conteudo.estoqueQuente.itens).toEqual([{ produto: 'Coca KS', quantidade: 7 }])
    expect(r.conteudo.imagem1).toBe(foto(3))
  })

  it('alguém grava no banco bem na hora em que este aparelho salva: junta e tenta de novo', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const inicial = banco.gravarDireto(RELATORIO_VAZIO(DIA))
    const pc = aparelho('pc', nuvem, banco)
    await pc.motor.iniciar(copia(inicial))
    pc.editar(() => ({ estragou: ['1 alface'] }))
    banco.antesDeGravar = () => {
      banco.gravarDireto({ ...RELATORIO_VAZIO(DIA), funcionariosQueComeram: ['Pâmela'] }, inicial.id)
    }
    const { juntou } = await pc.motor.salvar()
    const r = banco.registros.get(inicial.id)!
    expect(r.conteudo.estragou).toEqual(['1 alface'])
    expect(r.conteudo.funcionariosQueComeram).toEqual(['Pâmela'])
    expect(juntou).toContain('Funcionários que comeram')
  })

  it('os dois criaram o relatório do dia sem se ver (sem internet): o segundo junta no que já existe', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    nuvem.offline = true
    await pc.motor.iniciar()
    await cel.motor.iniciar()
    pc.editar(() => ({ sangrias: [sangria(5, 'gelo')], funcionariosQueComeram: ['Neto'] }))
    cel.editar(() => ({ funcionariosQueComeram: ['Neto'], estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 3 }] } }))
    nuvem.offline = false
    await pc.motor.salvar()
    await cel.motor.salvar()
    expect(banco.registros.size).toBe(1)
    const r = [...banco.registros.values()][0]
    expect(r.conteudo.sangrias).toEqual([sangria(5, 'gelo')])
    expect(r.conteudo.funcionariosQueComeram).toEqual(['Neto']) // os dois marcaram: entra uma vez
    expect(r.conteudo.estoqueQuente.itens).toEqual([{ produto: 'Coca KS', quantidade: 3 }])
  })

  it('o celular manda mais coisa bem na hora em que o PC salva: o PC salva e o que o celular mandou continua', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar()
    await cel.motor.iniciar()
    pc.editar(() => ({ sangrias: [sangria(12.5, 'pão')] }))
    await pc.motor.enviarAgora()
    await cel.motor.puxar()
    pc.editar(() => ({ estragou: ['arroz'] }))
    banco.antesDeGravar = async () => {
      cel.editar(() => ({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 6 }] } }))
      await cel.motor.enviarAgora()
    }
    await pc.motor.salvar()
    const id = [...banco.registros.keys()][0]
    expect(banco.registros.get(id)!.conteudo).toMatchObject({ sangrias: [sangria(12.5, 'pão')], estragou: ['arroz'], estoqueQuente: { itens: [] } })
    // o estoque mandado no meio continua no rascunho (e na tela do PC), como alteração ainda não salva
    expect(nuvem.linhas.get(CHAVE)).toMatchObject({ pendente: true, banco: { id }, conteudo: { estragou: ['arroz'] } })
    expect(pc.tela.conteudo.estoqueQuente.itens).toEqual([{ produto: 'Coca KS', quantidade: 6 }])
    expect(pc.motor.estadoAtual.pendente).toBe(true)

    await cel.motor.puxar()
    expect(cel.tela.conteudo).toMatchObject({ estragou: ['arroz'], sangrias: [sangria(12.5, 'pão')] })
    await cel.motor.salvar()
    expect(banco.registros.get(id)!.conteudo).toMatchObject({
      sangrias: [sangria(12.5, 'pão')],
      estragou: ['arroz'],
      estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 6 }] },
    })
    expect(nuvem.linhas.has(CHAVE)).toBe(false)
    await pc.motor.puxar()
    expect(pc.motor.estadoAtual.pendente).toBe(false)
  })

  it('rascunho velho deste aparelho (aba fechada) depois que o outro salvou: junta em vez de desfazer o outro', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const inicial = banco.gravarDireto({ ...RELATORIO_VAZIO(DIA), estragou: ['arroz'] })
    const local = new LocalFalso()
    const cel = aparelho('celular', nuvem, banco, local)
    await cel.motor.iniciar(copia(inicial))
    nuvem.offline = true // celular sem internet: fica só no aparelho
    cel.editar(() => ({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 5 }] } }))
    cel.motor.encerrar()

    const pc = aparelho('pc', new NuvemFalsa(), banco)
    await pc.motor.iniciar(copia(inicial))
    pc.editar(() => ({ estragou: [], sangrias: [sangria(40, 'gás')] }))
    await pc.motor.salvar()

    nuvem.offline = false
    const atual = await banco.ler({ id: inicial.id, data: DIA })
    const cel2 = aparelho('celular', nuvem, banco, local)
    await cel2.motor.iniciar(atual)
    expect(cel2.motor.estadoAtual.restaurado).not.toBeNull()
    expect(cel2.tela.conteudo.estoqueQuente.itens).toEqual([{ produto: 'Coca KS', quantidade: 5 }])
    expect(cel2.tela.conteudo.estragou).toEqual([]) // o PC tirou: continua tirado
    expect(cel2.tela.conteudo.sangrias).toEqual([sangria(40, 'gás')])
  })

  it('sem internet: guarda no aparelho e manda quando a internet volta', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    await pc.motor.iniciar()
    nuvem.offline = true
    pc.editar(() => ({ estragou: ['2 pães'] }))
    await pc.motor.enviarAgora()
    expect(pc.motor.estadoAtual.online).toBe(false)
    expect(pc.local.ler(CHAVE)?.conteudo.estragou).toEqual(['2 pães'])
    await expect(pc.motor.salvar()).rejects.toThrow(/Sem conexão/)
    nuvem.offline = false
    await pc.motor.enviarAgora()
    expect(pc.motor.estadoAtual.online).toBe(true)
    expect(nuvem.linhas.get(CHAVE)?.conteudo).toMatchObject({ estragou: ['2 pães'] })
  })

  it('a mesma coisa mudada nos dois: fica a deste aparelho e avisa, mesmo sem nada mudar na tela', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const contar = (quantidade: number) => () => ({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade }] } })
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar()
    await cel.motor.iniciar()
    pc.editar(contar(24))
    await pc.motor.enviarAgora()
    await cel.motor.puxar()
    pc.editar(contar(20))
    cel.editar(contar(30))
    await pc.motor.enviarAgora()
    await cel.motor.enviarAgora()
    expect(cel.tela.conteudo.estoqueQuente.itens[0].quantidade).toBe(30)
    expect(cel.motor.estadoAtual.chegou?.conflitos).toEqual(['Estoque (Coca KS)'])
    await pc.motor.puxar()
    expect(pc.tela.conteudo.estoqueQuente.itens[0].quantidade).toBe(30)
    expect(pc.motor.estadoAtual.chegou).toMatchObject({ campos: ['Estoque'], conflitos: [] })
    // O aviso continua até a pessoa fechar, mesmo chegando outra coisa depois.
    pc.editar(() => ({ estragou: ['pão'] }))
    await pc.motor.enviarAgora()
    await cel.motor.puxar()
    expect(cel.motor.estadoAtual.chegou?.conflitos).toEqual(['Estoque (Coca KS)'])
    cel.motor.limparAviso()
    expect(cel.motor.estadoAtual.chegou).toBeNull()
  })

  it('dia já salvo abre preenchido sem internet, e o que for mudado se junta quando ela volta', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const local = new LocalFalso()
    const cel = aparelho('celular', nuvem, banco, local)
    await cel.motor.iniciar()
    cel.editar(() => ({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 24 }] }, imagem1: foto(1) }))
    await cel.motor.salvar()
    cel.motor.encerrar()
    expect(local.ler(CHAVE)).toMatchObject({ pendente: false, conteudo: { imagem1: assinaturaFoto(foto(1)) } })

    nuvem.offline = true
    const cel2 = aparelho('celular', nuvem, banco, local)
    await cel2.motor.iniciar()
    expect(cel2.motor.estadoAtual).toMatchObject({ pronto: true, online: false, pendente: false, restaurado: null, banco: { id: 'r1' } })
    expect(cel2.tela.conteudo.estoqueQuente.itens).toEqual([{ produto: 'Coca KS', quantidade: 24 }])
    cel2.editar((c) => ({ estoqueQuente: { itens: [...c.estoqueQuente.itens, { produto: 'Sprite', quantidade: 6 }] } }))
    // Enquanto isso, o PC mudou e salvou outra coisa.
    const pc = aparelho('pc', new NuvemFalsa(), banco)
    await pc.motor.iniciar()
    pc.editar(() => ({ estragou: ['pão'] }))
    await pc.motor.salvar()

    nuvem.offline = false
    await cel2.motor.salvar()
    expect(banco.registros.get('r1')!.conteudo).toMatchObject({
      estragou: ['pão'],
      imagem1: foto(1),
      estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 24 }, { produto: 'Sprite', quantidade: 6 }] },
    })
  })

  it('dia salvo que foi excluído em outro aparelho: abre vazio, sem o susto de "foi excluído"', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const local = new LocalFalso()
    const cel = aparelho('celular', nuvem, banco, local)
    await cel.motor.iniciar()
    cel.editar(() => ({ estragou: ['pão'] }))
    await cel.motor.salvar()
    cel.motor.encerrar()
    banco.registros.clear()
    const cel2 = aparelho('celular', nuvem, banco, local)
    await cel2.motor.iniciar()
    expect(cel2.tela.conteudo).toEqual(RELATORIO_VAZIO(DIA))
    expect(cel2.motor.estadoAtual).toMatchObject({ excluido: false, banco: null, pendente: false })
    expect(local.ler(CHAVE)).toBeNull()
  })

  it('internet que cai e volta: o que ficou esperando vai logo na primeira conferência que responder', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const cel = aparelho('celular', nuvem, banco)
    await cel.motor.iniciar()
    nuvem.offline = true
    cel.editar(() => ({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 24 }] } }))
    expect(cel.motor.estadoAtual.aEnviar).toBe(true)
    await cel.motor.enviarAgora()
    expect(cel.motor.estadoAtual).toMatchObject({ online: false, aEnviar: true })

    nuvem.offline = false
    await cel.motor.puxar()
    await vi.advanceTimersByTimeAsync(1) // sem esperar os 10 segundos da nova tentativa
    expect(nuvem.linhas.get(CHAVE)?.conteudo).toMatchObject({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 24 }] } })
    expect(cel.motor.estadoAtual).toMatchObject({ online: true, aEnviar: false, pendente: true })
  })

  it('os dois acrescentam uma linha na mesma lista ao mesmo tempo: não ficam trocando a ordem sem parar', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar()
    await cel.motor.iniciar()
    pc.editar(() => ({ sangrias: [sangria(10, 'gelo')] }))
    cel.editar(() => ({ sangrias: [sangria(20, 'pão')] }))
    await pc.motor.enviarAgora()
    await cel.motor.enviarAgora()
    await pc.motor.puxar()
    // Cada um continua com a sua linha no lugar em que estava sendo escrita.
    expect(pc.tela.conteudo.sangrias.map((s) => s.motivo)).toEqual(['gelo', 'pão'])
    expect(cel.tela.conteudo.sangrias.map((s) => s.motivo)).toEqual(['pão', 'gelo'])

    const gravadas = nuvem.gravacoes
    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(4000)
      await pc.motor.puxar()
      await cel.motor.puxar()
    }
    expect(nuvem.gravacoes).toBe(gravadas)

    // Um salva: no outro também não falta salvar nada.
    await pc.motor.salvar()
    await cel.motor.puxar()
    expect(cel.motor.estadoAtual).toMatchObject({ pendente: false, aEnviar: false })
    expect([...banco.registros.values()][0].conteudo.sangrias).toHaveLength(2)
  })

  it('banco sem a tabela de rascunhos: o que foi digitado não some e salvar junta com o que o outro salvou', async () => {
    const nuvem = new NuvemFalsa()
    nuvem.semTabela = true
    const banco = new BancoFalso()
    const inicial = banco.gravarDireto(RELATORIO_VAZIO(DIA))
    const pc = aparelho('pc', nuvem, banco)
    await pc.motor.iniciar(copia(inicial))
    pc.editar(() => ({ estragou: ['arroz'] }))
    await pc.motor.enviarAgora()
    await pc.motor.puxar()
    expect(pc.tela.conteudo.estragou).toEqual(['arroz'])
    banco.gravarDireto({ ...RELATORIO_VAZIO(DIA), funcionariosQueComeram: ['Neto'] }, inicial.id)
    await pc.motor.puxar()
    expect(pc.tela.conteudo).toMatchObject({ estragou: ['arroz'], funcionariosQueComeram: ['Neto'] })
    await pc.motor.salvar()
    expect(banco.registros.get(inicial.id)!.conteudo).toMatchObject({ estragou: ['arroz'], funcionariosQueComeram: ['Neto'] })
  })

  it('a nuvem recusou o rascunho deste aparelho: salvar leva o que está na tela e o que o outro já mandou', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar()
    await cel.motor.iniciar()
    cel.editar(() => ({ funcionariosQueComeram: ['Neto'] }))
    await cel.motor.enviarAgora()
    nuvem.recusa = true
    pc.editar(() => ({ estragou: ['arroz'] }))
    await pc.motor.enviarAgora()
    const { registro } = await pc.motor.salvar()
    expect(registro.conteudo).toMatchObject({ estragou: ['arroz'], funcionariosQueComeram: ['Neto'] })
    expect(pc.motor.estadoAtual.pendente).toBe(false)
    await cel.motor.puxar()
    expect(cel.tela.conteudo).toMatchObject({ estragou: ['arroz'], funcionariosQueComeram: ['Neto'] })
    expect(cel.motor.estadoAtual.pendente).toBe(false)
  })

  it('foto do outro aparelho que ainda não deu para baixar não é apagada (tenta de novo depois)', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar()
    await cel.motor.iniciar()
    cel.editar(() => ({ imagem1: foto(9) }))
    await cel.motor.enviarAgora()
    const fotoNaNuvem = nuvem.fotos.get(assinaturaFoto(foto(9))!)!
    nuvem.fotos.clear() // ainda não chegou
    await pc.motor.puxar()
    expect(pc.tela.conteudo.imagem1).toBe(assinaturaFoto(foto(9))) // a tela mostra "recebendo a foto"
    pc.editar(() => ({ estragou: ['gelo'] }))
    await pc.motor.enviarAgora()
    expect(nuvem.linhas.get(CHAVE)!.conteudo).toMatchObject({ imagem1: assinaturaFoto(foto(9)), estragou: ['gelo'] })
    await expect(pc.motor.salvar()).rejects.toThrow(/ainda está chegando/)
    nuvem.fotos.set(assinaturaFoto(foto(9))!, fotoNaNuvem)
    await pc.motor.puxar()
    expect(pc.tela.conteudo.imagem1).toBe(foto(9))
    expect(pc.motor.estadoAtual.chegou?.campos).toEqual(['Print 1'])
  })

  it('o que é digitado enquanto salva continua na tela (como alteração não salva)', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    await pc.motor.iniciar()
    pc.editar(() => ({ estragou: ['arroz'] }))
    banco.antesDeGravar = () => pc.editar((c) => ({ estragou: [...c.estragou, 'feijão'] }))
    await pc.motor.salvar()
    expect([...banco.registros.values()][0].conteudo.estragou).toEqual(['arroz'])
    expect(pc.tela.conteudo.estragou).toEqual(['arroz', 'feijão'])
    expect(pc.motor.estadoAtual.pendente).toBe(true)
  })

  it('relatório excluído no outro aparelho: avisa e salvar cria de novo', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const inicial = banco.gravarDireto({ ...RELATORIO_VAZIO(DIA), estragou: ['arroz'] })
    const pc = aparelho('pc', nuvem, banco)
    await pc.motor.iniciar(copia(inicial))
    pc.editar(() => ({ sangrias: [sangria(3, 'gelo')] }))
    banco.registros.clear()
    await pc.motor.puxar()
    expect(pc.motor.estadoAtual.excluido).toBe(true)
    await pc.motor.salvar()
    expect(banco.registros.size).toBe(1)
    expect([...banco.registros.values()][0].conteudo.sangrias).toEqual([sangria(3, 'gelo')])
  })
})

/**
 * O envio chega à nuvem, mas a resposta não volta (a internet cai no meio, ou o app é fechado). Quando a nuvem
 * responder de novo, o que está lá parece ter vindo do outro aparelho: juntar assim trazia de volta o número apagado
 * e repetia a linha corrigida. E a linha repetida entra na soma.
 */
describe('sincronia com a internet falhando no meio', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const contagem = (quantidade: number) => ({ itens: [{ produto: 'Coca KS', quantidade }] })
  const errado = { sangrias: [sangria(1, 'pão'), sangria(9, 'gelo')], estoqueQuente: contagem(2) }
  const certo = { sangrias: [sangria(12.5, 'pão')], estoqueQuente: contagem(24) }

  /** PC e celular na mesma noite; o celular manda `errado`, mas não fica sabendo que chegou. */
  async function envioSemResposta() {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar()
    await cel.motor.iniciar()
    nuvem.perderResposta = true
    cel.editar(() => errado)
    await cel.motor.enviarAgora()
    expect(cel.motor.estadoAtual.online).toBe(false)
    expect(nuvem.linhas.get(CHAVE)!.conteudo).toMatchObject(errado)
    return { nuvem, banco, pc, cel }
  }

  /** Os dois mostram só `certo`, e é ele que fica salvo. */
  async function conferir({ nuvem, banco, pc, cel }: Awaited<ReturnType<typeof envioSemResposta>>) {
    for (let i = 0; i < 2; i++) {
      await cel.motor.enviarAgora()
      await pc.motor.puxar()
      await cel.motor.puxar()
    }
    expect(pc.tela.conteudo).toMatchObject(certo)
    expect(cel.tela.conteudo).toMatchObject(certo)
    expect(cel.motor.estadoAtual.chegou).toBeNull() // foi ele mesmo que mandou
    await pc.motor.salvar()
    await cel.motor.puxar()
    expect(banco.registros.size).toBe(1)
    expect([...banco.registros.values()][0].conteudo).toMatchObject(certo)
    expect(cel.motor.estadoAtual).toMatchObject({ pendente: false, aEnviar: false })
    expect(nuvem.linhas.has(CHAVE)).toBe(false)
  }

  it('a linha corrigida em seguida não fica repetida, e a apagada não volta', async () => {
    const noite = await envioSemResposta()
    noite.cel.editar(() => certo)
    await conferir(noite)
  })

  it('o app foi fechado antes de a internet voltar: ao abrir de novo, também não', async () => {
    const noite = await envioSemResposta()
    noite.nuvem.offline = true
    noite.cel.editar(() => certo)
    await noite.cel.motor.enviarAgora()
    noite.nuvem.offline = false
    noite.cel = aparelho('celular', noite.nuvem, noite.banco, noite.cel.local)
    await noite.cel.motor.iniciar()
    expect(noite.cel.tela.conteudo).toMatchObject(certo)
    await conferir(noite)
  })

  it('o outro aparelho já juntou o envio e mandou mais coisa', async () => {
    const noite = await envioSemResposta()
    await noite.pc.motor.puxar()
    noite.pc.editar(() => ({ estragou: ['arroz'] }))
    await noite.pc.motor.enviarAgora()
    noite.cel.editar(() => certo)
    await noite.cel.motor.puxar()
    expect(noite.cel.tela.conteudo).toMatchObject({ ...certo, estragou: ['arroz'] })
    expect(noite.cel.motor.estadoAtual.chegou?.campos).toEqual(['Estragou']) // só isso veio do PC
    noite.cel.motor.limparAviso()
    await conferir(noite)
  })

  it('o outro aparelho já salvou com o envio dentro', async () => {
    const noite = await envioSemResposta()
    await noite.pc.motor.salvar()
    expect(noite.nuvem.linhas.has(CHAVE)).toBe(false)
    noite.cel.editar(() => certo)
    await conferir(noite)
  })

  it('o envio só chega depois que o app foi fechado e aberto de novo, e o outro salva com ele', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    let cel = aparelho('celular', nuvem, banco)
    await cel.motor.iniciar()
    const presas: (() => Promise<unknown>)[] = (nuvem.presas = [])
    cel.editar(() => errado)
    void cel.motor.enviarAgora()
    await vi.advanceTimersByTimeAsync(10)
    nuvem.presas = null
    // Nesse meio tempo o PC salvou outra coisa, que o celular já vê ao abrir de novo.
    await pc.motor.iniciar()
    pc.editar(() => ({ marmitas: [{ prato: 'Bife', quantidade: 3 }] }))
    await pc.motor.salvar()
    cel = aparelho('celular', nuvem, banco, cel.local)
    await cel.motor.iniciar()
    cel.editar(() => certo)
    for (const chegar of presas) await chegar()
    await pc.motor.salvar()
    expect(pc.tela.conteudo).toMatchObject(errado)
    await cel.motor.puxar()
    expect(cel.tela.conteudo).toMatchObject({ ...certo, marmitas: [{ prato: 'Bife', quantidade: 3 }] })
    expect(cel.motor.estadoAtual.chegou?.campos).toEqual(['Marmitas']) // só isso veio do PC
    cel.motor.limparAviso()
    await conferir({ nuvem, banco, pc, cel })
  })

  it('muitas tentativas sem internet no meio: ainda reconhece a que tinha chegado', async () => {
    const noite = await envioSemResposta()
    noite.nuvem.offline = true
    for (let i = 1; i <= 40; i++) {
      noite.cel.editar(() => ({ sangrias: [sangria(i, 'pão')] }))
      await noite.cel.motor.enviarAgora()
    }
    noite.nuvem.offline = false
    noite.cel.editar(() => certo)
    await conferir(noite)
  })

  it('salvar sem resposta e tentar de novo: salva uma vez só, sem avisar que chegou coisa do outro', async () => {
    for (const comRascunho of [true, false]) {
      const nuvem = new NuvemFalsa()
      const banco = new BancoFalso()
      const cel = aparelho('celular', nuvem, banco)
      await cel.motor.iniciar()
      cel.editar(() => errado)
      if (comRascunho) await cel.motor.enviarAgora()
      banco.depoisDeGravar = () => Promise.reject(new TypeError('Failed to fetch'))
      await expect(cel.motor.salvar()).rejects.toThrow(/Sem conexão/)
      expect(await cel.motor.salvar()).toMatchObject({ registro: { conteudo: errado }, juntou: [], conflitos: [] })
      expect(banco.registros.size).toBe(1)

      // O mesmo, corrigindo antes de tentar de novo.
      cel.editar(() => ({ sangrias: [sangria(5, 'pão')], imagem1: foto(1) }))
      banco.depoisDeGravar = () => Promise.reject(new TypeError('Failed to fetch'))
      await expect(cel.motor.salvar()).rejects.toThrow(/Sem conexão/)
      cel.editar(() => ({ ...certo, imagem1: null }))
      const { registro } = await cel.motor.salvar()
      expect(registro.conteudo).toMatchObject({ ...certo, imagem1: null })
      expect(cel.motor.estadoAtual).toMatchObject({ pendente: false, aEnviar: false, chegou: null })
    }
  })

  it('salvar sem resposta: a próxima conferência mostra que está salvo e tira o rascunho da nuvem', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const cel = aparelho('celular', nuvem, banco)
    await cel.motor.iniciar()
    cel.editar(() => certo)
    banco.depoisDeGravar = () => Promise.reject(new TypeError('Failed to fetch'))
    await expect(cel.motor.salvar()).rejects.toThrow(/Sem conexão/)
    expect(nuvem.linhas.get(CHAVE)?.pendente).toBe(true)
    await cel.motor.puxar()
    expect(cel.motor.estadoAtual).toMatchObject({ pendente: false, aEnviar: false, chegou: null, banco: { id: 'r1' } })
    expect(nuvem.linhas.has(CHAVE)).toBe(false)
  })

  it('sai da tela com um envio no meio do caminho e volta: não é coisa do outro aparelho', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    await pc.motor.iniciar()
    let cel = aparelho('celular', nuvem, banco, undefined, abrirSincronizador)
    await cel.motor.iniciar()
    let responder = () => {}
    nuvem.segurarResposta = new Promise((ok) => (responder = ok))
    cel.editar(() => errado)
    const enviando = cel.motor.enviarAgora()
    await vi.advanceTimersByTimeAsync(10)
    expect(nuvem.linhas.has(CHAVE)).toBe(true)

    cel.motor.encerrar()
    cel = aparelho('celular', nuvem, banco, cel.local, abrirSincronizador)
    const voltando = cel.motor.iniciar()
    await Promise.resolve()
    expect(cel.tela.conteudo).toMatchObject(errado) // aparece na hora, sem esperar a resposta
    expect(cel.motor.estadoAtual).toMatchObject({ pronto: true, pendente: true })
    cel.editar(() => certo) // e já dá para corrigir
    await vi.advanceTimersByTimeAsync(10)
    responder()
    await Promise.all([enviando, voltando])
    await conferir({ nuvem, banco, pc, cel })

    // Com tudo terminado, o próximo a abrir já é outro.
    const antes = cel.motor
    antes.encerrar()
    await vi.advanceTimersByTimeAsync(10)
    expect(aparelho('celular', nuvem, banco, cel.local, abrirSincronizador).motor).not.toBe(antes)
  })

  it('…mas, se nesse meio tempo outra tela mexeu na cópia deste aparelho, vale a cópia', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const cel = aparelho('celular', nuvem, banco, undefined, abrirSincronizador)
    await cel.motor.iniciar()
    let responder = () => {}
    nuvem.segurarResposta = new Promise((ok) => (responder = ok))
    cel.editar(() => ({ estragou: ['arroz'] }))
    void cel.motor.enviarAgora()
    await vi.advanceTimersByTimeAsync(10)
    cel.motor.encerrar()
    levarParaOutroDia(cel.local, DOC_RELATORIO, CHAVE, DIA, { ...RELATORIO_VAZIO(DIA), ...certo }, new Date(Date.now() + 1000))
    const outro = aparelho('celular', nuvem, banco, cel.local, abrirSincronizador)
    expect(outro.motor).not.toBe(cel.motor)
    responder()
    await outro.motor.iniciar()
    expect(outro.tela.conteudo).toMatchObject({ ...certo, estragou: ['arroz'] })
  })
})

describe('os dois aparelhos salvando', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('um corrige uma linha e salva, e o outro confere antes de o rascunho sair da nuvem: ela não fica repetida', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar()
    await cel.motor.iniciar()
    pc.editar(() => ({ sangrias: [sangria(1, 'pão')] }))
    await pc.motor.enviarAgora()
    await cel.motor.puxar()
    pc.editar(() => ({ sangrias: [sangria(12.5, 'pão')] }))
    banco.depoisDeGravar = () => cel.motor.puxar()
    await pc.motor.salvar()
    expect(cel.tela.conteudo.sangrias).toEqual([sangria(12.5, 'pão')])
    expect(cel.motor.estadoAtual.pendente).toBe(false)
  })

  it('um salva de novo enquanto o outro, que não viu o primeiro salvamento, manda mais coisa: nada some', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar()
    await cel.motor.iniciar()
    pc.editar(() => ({ sangrias: [sangria(12.5, 'pão')] }))
    await pc.motor.salvar()
    cel.editar(() => ({ estragou: ['arroz'] }))
    await cel.motor.enviarAgora()
    banco.depoisDeGravar = async () => {
      cel.editar(() => ({ estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 24 }] } }))
      await cel.motor.enviarAgora()
    }
    await pc.motor.salvar()
    await cel.motor.puxar()
    const tudo = { sangrias: [sangria(12.5, 'pão')], estragou: ['arroz'], estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 24 }] } }
    expect(pc.tela.conteudo).toMatchObject(tudo)
    expect(cel.tela.conteudo).toMatchObject(tudo)
    await cel.motor.salvar()
    expect([...banco.registros.values()].map((r) => r.conteudo)).toMatchObject([tudo])
  })

  it('um corrige uma linha bem na hora em que o outro salva: ela não fica repetida', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar()
    await cel.motor.iniciar()
    cel.editar(() => ({ sangrias: [sangria(1, 'pão'), sangria(9, 'gelo')] }))
    await cel.motor.enviarAgora()
    // O registro já está salvo, mas o PC ainda não tirou o rascunho da nuvem.
    banco.depoisDeGravar = async () => {
      cel.editar(() => ({ sangrias: [sangria(12.5, 'pão')] }))
      await cel.motor.enviarAgora()
    }
    await pc.motor.salvar()
    await cel.motor.puxar()
    await pc.motor.puxar()
    expect(pc.tela.conteudo.sangrias).toEqual([sangria(12.5, 'pão')])
    expect(cel.tela.conteudo.sangrias).toEqual([sangria(12.5, 'pão')])
    // Cada um salva o que tem na tela, quase juntos.
    await Promise.all([pc.motor.salvar(), cel.motor.salvar()])
    expect([...banco.registros.values()].map((r) => r.conteudo.sangrias)).toEqual([[sangria(12.5, 'pão')]])
    await pc.motor.puxar()
    for (const a of [pc, cel]) expect(a.motor.estadoAtual).toMatchObject({ pendente: false, aEnviar: false })
  })

  it('quem ainda não viu o que o outro salvou manda um rascunho novo: nada do que foi salvo some', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    const cel = aparelho('celular', nuvem, banco)
    await pc.motor.iniciar()
    await cel.motor.iniciar()
    cel.editar(() => ({ sangrias: [sangria(12.5, 'pão')], estragou: ['arroz'] }))
    await cel.motor.salvar()
    pc.editar(() => ({ sangrias: [sangria(80, 'gás')] }))
    await pc.motor.enviarAgora()
    expect(nuvem.linhas.get(CHAVE)).toMatchObject({ banco: null })
    await cel.motor.puxar()
    await pc.motor.puxar()
    for (const a of [pc, cel]) {
      expect(a.tela.conteudo.estragou).toEqual(['arroz'])
      expect([...a.tela.conteudo.sangrias].sort((x, y) => x.valor - y.valor)).toEqual([sangria(12.5, 'pão'), sangria(80, 'gás')])
    }
  })

  it('rascunho de um aparelho que ainda está na versão anterior do app: junta do mesmo jeito', async () => {
    const nuvem = new NuvemFalsa()
    const banco = new BancoFalso()
    const pc = aparelho('pc', nuvem, banco)
    await pc.motor.iniciar()
    const antigo: EnvelopeRascunho<ConteudoRelatorio> = {
      v: 2,
      versao: 'antiga',
      conteudo: { ...RELATORIO_VAZIO(DIA), sangrias: [sangria(12.5, 'pão')] },
      banco: null,
      aparelho: 'celular',
      pendente: true,
      salvoEm: new Date().toISOString(),
    }
    nuvem.linhas.set(CHAVE, antigo as EnvelopeRascunho)
    pc.editar(() => ({ estragou: ['arroz'] }))
    await pc.motor.salvar()
    expect([...banco.registros.values()][0].conteudo).toMatchObject({ sangrias: [sangria(12.5, 'pão')], estragou: ['arroz'] })
    expect(nuvem.linhas.has(CHAVE)).toBe(false)
  })
})
