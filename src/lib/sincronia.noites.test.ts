import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { abrirSincronizador, CacheFotos, Sincronizador, type AdaptadorBanco, type ArmazemRemoto, type EnvelopeRascunho, type RegistroBanco } from './sincronia'
import { DOC_RELATORIO } from './documentos'
import { assinaturaFoto, RELATORIO_VAZIO, type ConteudoRelatorio } from './mesclagem'

/**
 * Noites ao acaso: o PC e o celular preenchem o mesmo relatório, salvam, saem da tela e fecham o app, com os pedidos
 * demorando e se perdendo no caminho. No fim, o que está salvo e o que aparece nos dois tem de ser exatamente o que
 * as pessoas deixaram: nada some, nada apagado volta, nenhuma linha fica repetida.
 *
 * Cada noite tem um número, e a mesma noite sempre se repete igual. Para rodar muitas (vale a pena ao mexer na
 * sincronia): VITE_NOITES=5000 npx vitest run src/lib/sincronia.noites.test.ts
 */
const NOITES = Number(import.meta.env.VITE_NOITES ?? 200)
const PASSOS = 25
const DIA = '2026-11-07'
const CHAVE = 'relatorio'

const copia = <T,>(x: T): T => structuredClone(x)
const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))
const nunca = <T,>() => new Promise<T>(() => {})
/** Como no relatório de verdade: ao salvar, copia um valor do fechamento. */
const preparar = (c: ConteudoRelatorio): ConteudoRelatorio => ({ ...c, aberturaCaixa: 100 })

/** Números "ao acaso" (de 0 a 1) que são sempre os mesmos para a mesma noite. */
function sorteador(noite: number) {
  let a = Math.imul(noite, 0x9e3779b9)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Deixa o tempo passar até isto terminar. */
async function terminar<T>(p: Promise<T>): Promise<T> {
  let fim = false
  const acabou = () => (fim = true)
  p.then(acabou, acabou)
  for (let i = 0; i < 1000 && !fim; i++) await vi.advanceTimersByTimeAsync(500)
  if (!fim) throw new Error('a sincronia ficou parada')
  return p
}

/** O que importa conferir, sempre na mesma ordem. */
const resumo = (c: ConteudoRelatorio) => ({
  abertura: c.aberturaCaixa,
  prints: [c.imagem1, c.imagem2].map(assinaturaFoto),
  sangrias: c.sangrias.map((s) => `${s.motivo} = ${s.valor}`).sort(),
  estoque: c.estoqueQuente.itens.filter((i) => i.quantidade > 0).map((i) => `${i.produto} = ${i.quantidade}`).sort(),
})

async function noite(numero: number, falha: number) {
  const acaso = sorteador(numero)
  const dado = (lados: number) => Math.floor(acaso() * lados)
  let internetBoa = true

  // ─── Nuvem ───────────────────────────────────────────────
  const rascunhos = new Map<string, EnvelopeRascunho>()
  const fotos = new Map<string, string>()
  let registro: RegistroBanco<ConteudoRelatorio> | null = null
  let gravacoes = 0

  /** Um pedido demora, pode não chegar e pode chegar sem a resposta voltar (ou o app ser fechado nesse meio tempo). */
  async function pedir<T>(app: { aberto: boolean }, fazer: () => T, semResposta: () => T): Promise<T> {
    if (!app.aberto) return nunca()
    const sorte = internetBoa ? 1 : acaso()
    await espera(dado(150))
    const feito = sorte < falha / 2 ? null : { resposta: fazer() }
    await espera(dado(150))
    if (!app.aberto) return nunca()
    return feito && sorte >= falha ? feito.resposta : semResposta()
  }

  const remoto = (app: { aberto: boolean }): ArmazemRemoto => ({
    ler: (k) => pedir<EnvelopeRascunho | null | undefined>(app, () => copia(rascunhos.get(k) ?? null), () => undefined),
    versao: (k) => pedir<string | null | undefined>(app, () => rascunhos.get(k)?.versao ?? null, () => undefined),
    gravar: (k, env, esperado) =>
      pedir<boolean | undefined>(app, () => {
        if ((rascunhos.get(k)?.versao ?? null) !== esperado) return false
        rascunhos.set(k, copia(env))
        return true
      }, () => undefined),
    apagar: (k, esperado) =>
      pedir<boolean | undefined>(app, () => {
        if (esperado !== null && rascunhos.get(k)?.versao !== esperado) return false
        rascunhos.delete(k)
        return true
      }, () => undefined),
    lerFoto: (sig) => pedir<string | null | undefined>(app, () => fotos.get(sig) ?? null, () => undefined),
    gravarFoto: (sig, dataUrl) => pedir(app, () => Boolean(fotos.set(sig, dataUrl)), () => false),
    apagarFoto: async (sig) => void pedir(app, () => fotos.delete(sig), () => false),
  })

  const caiu = (): never => {
    throw new TypeError('Failed to fetch')
  }
  const banco = (app: { aberto: boolean }): AdaptadorBanco<ConteudoRelatorio> => ({
    ler: () => pedir(app, () => copia(registro), caiu),
    versao: () => pedir(app, () => registro && { id: registro.id, versao: registro.versao }, caiu),
    gravar: (conteudo, esperado) =>
      pedir(app, () => {
        if ((registro?.versao ?? null) !== (esperado?.versao ?? null)) return 'conflito'
        registro = { id: 'r1', versao: `v${++gravacoes}`, data: DIA, conteudo: copia(DOC_RELATORIO.normalizar(conteudo)) }
        return copia(registro)
      }, caiu),
  })

  // ─── Aparelhos ───────────────────────────────────────────
  /** Abre a tela. `app` = o que já estava aberto (só saiu da tela); sem ele, o app começa do zero. */
  function abrir(quem: 'pc' | 'celular', guardado = new Map<string, string>(), app?: { aberto: boolean }) {
    const vida = app ?? { aberto: true }
    const tela = { conteudo: RELATORIO_VAZIO(DIA) }
    const cfg = {
      chave: CHAVE,
      dataDocumento: DIA,
      aparelho: `${quem} da noite ${numero}`,
      tipo: DOC_RELATORIO,
      banco: banco(vida),
      remoto: remoto(vida),
      local: {
        ler: (k: string) => JSON.parse(guardado.get(k) ?? 'null') as unknown,
        gravar: (k: string, v: unknown) => Boolean(vida.aberto && guardado.set(k, JSON.stringify(v))),
        apagar: (k: string) => void (vida.aberto && guardado.delete(k)),
      },
      aplicar: (c: ConteudoRelatorio) => {
        if (vida.aberto) tela.conteudo = c
      },
      fotos: new CacheFotos(),
      ociosoMs: 1200,
      relogio: () => Date.now(),
    }
    return { quem, guardado, vida, tela, motor: app ? abrirSincronizador(cfg) : new Sincronizador(cfg) }
  }

  const aparelhos = [abrir('pc'), abrir('celular')]
  await terminar(Promise.all(aparelhos.map((a) => a.motor.iniciar())))
  internetBoa = false

  // ─── Pessoas ─────────────────────────────────────────────
  // Cada uma mexe só no que é dela (os dois mudando a mesma linha é outra história: ficam as duas).
  const certo = { sangrias: new Map<string, number>(), estoque: new Map<string, number>(), prints: [null, null] as (string | null)[] }
  let linhas = 0

  function mexer({ quem, tela, motor }: (typeof aparelhos)[number]) {
    if (!motor.estadoAtual.pronto) return
    const editar = (mudanca: Partial<ConteudoRelatorio>) => {
      tela.conteudo = { ...tela.conteudo, ...mudanca }
      motor.editar(tela.conteudo)
    }
    const { sangrias, estoqueQuente } = tela.conteudo
    const minhas = sangrias.filter((s) => s.motivo.startsWith(quem))
    const minha = minhas[dado(minhas.length)]
    const oque = dado(11)
    if (oque === 0) {
      const print = dado(5) === 0 ? null : `data:image/jpeg;base64,${'Q'.repeat(300)}${dado(1e6)}`
      certo.prints[quem === 'pc' ? 0 : 1] = print
      editar(quem === 'pc' ? { imagem1: print } : { imagem2: print })
    } else if (oque <= 3 || (oque <= 7 && !minha)) {
      const [motivo, valor] = [`${quem} ${++linhas}`, 1 + dado(9)]
      certo.sangrias.set(motivo, valor)
      editar({ sangrias: [...sangrias, { valor, motivo, tipo: 'compra' }] })
    } else if (oque <= 6) {
      const valor = 10 + dado(90)
      certo.sangrias.set(minha.motivo, valor)
      editar({ sangrias: sangrias.map((s) => (s === minha ? { ...s, valor } : s)) })
    } else if (oque === 7) {
      certo.sangrias.delete(minha.motivo)
      editar({ sangrias: sangrias.filter((s) => s !== minha) })
    } else {
      const [produto, quantidade] = [`${quem} ${dado(3)}`, dado(30)]
      certo.estoque.set(produto, quantidade)
      editar({ estoqueQuente: { itens: [...estoqueQuente.itens.filter((i) => i.produto !== produto), { produto, quantidade }] } })
    }
  }

  const andamento: Promise<unknown>[] = []
  for (let passo = 0; passo < PASSOS; passo++) {
    const i = dado(2)
    const { quem, guardado, vida, motor } = aparelhos[i]
    const oque = dado(100)
    if (oque < 45) mexer(aparelhos[i])
    else if (oque < 60) await vi.advanceTimersByTimeAsync(200 + dado(4000))
    else if (oque < 76) void motor.puxar()
    else if (oque < 82) void motor.enviarAgora()
    else if (oque < 91) void motor.salvar(preparar).catch(() => {}) // (sem internet: a pessoa vê o aviso)
    else {
      const fechou = dado(2) === 0
      if (fechou) vida.aberto = false
      else motor.encerrar()
      aparelhos[i] = abrir(quem, guardado, fechou ? undefined : vida)
      andamento.push(aparelhos[i].motor.iniciar())
      await Promise.resolve()
      if (dado(2) === 0) mexer(aparelhos[i]) // já mexe assim que a tela aparece
    }
    if (dado(2) === 0) await vi.advanceTimersByTimeAsync(dado(400))
  }

  // ─── Fim da noite: a internet melhora, os dois conferem e um deles salva ───
  internetBoa = true
  await vi.advanceTimersByTimeAsync(60_000)
  for (let volta = 0; volta < 4; volta++) {
    for (const { motor } of aparelhos) {
      await vi.advanceTimersByTimeAsync(1500)
      await terminar(motor.puxar().then(() => motor.enviarAgora()))
    }
  }
  const { registro: salvo } = await terminar(aparelhos[dado(2)].motor.salvar(preparar))
  for (const { motor } of [...aparelhos, ...aparelhos]) await terminar(motor.puxar())
  const fim = {
    salvo: resumo(salvo.conteudo),
    telas: aparelhos.map((a) => resumo(a.tela.conteudo)),
    faltaSalvar: [...aparelhos.map((a) => a.motor.estadoAtual.pendente), ...[...rascunhos.values()].map((r) => r.pendente)].some(Boolean),
  }
  for (const { motor } of aparelhos) motor.encerrar()
  await vi.advanceTimersByTimeAsync(1000)

  const esperado = resumo({
    ...RELATORIO_VAZIO(DIA),
    aberturaCaixa: 100,
    imagem1: certo.prints[0],
    imagem2: certo.prints[1],
    sangrias: [...certo.sangrias].map(([motivo, valor]) => ({ valor, motivo, tipo: 'compra' })),
    estoqueQuente: { itens: [...certo.estoque].map(([produto, quantidade]) => ({ produto, quantidade })) },
  })
  return { fim, esperado: { salvo: esperado, telas: [esperado, esperado], faltaSalvar: false } }
}

describe(`${NOITES} noites ao acaso no PC e no celular`, () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  for (const [internet, falha] of [['boa', 0], ['ruim (3 em cada 10 pedidos se perdem)', 0.3]] as const) {
    it(`com a internet ${internet}, fica salvo exatamente o que as pessoas deixaram`, { timeout: 60_000 + NOITES * 100 }, async () => {
      for (let n = 1; n <= NOITES; n++) {
        const { fim, esperado } = await noite(n, falha)
        expect(fim, `noite ${n}`).toEqual(esperado)
      }
    })
  }
})
