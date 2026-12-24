import { describe, expect, it } from 'vitest'
import { assinaturaFoto } from './mesclagem'
import { interpretarChave, juntarRascunhos, rascunhosDoAparelho, rascunhosSoDesteAparelho, temConteudo, type RascunhoAberto } from './rascunhosAbertos'

const id = '11111111-2222-4333-8444-555555555555'

/** Roda com um armazenamento de aparelho só do teste. */
function comAparelho(testar: (dados: Map<string, string>) => void) {
  const original = globalThis.localStorage
  const dados = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      get length() {
        return dados.size
      },
      key: (i: number) => [...dados.keys()][i] ?? null,
      getItem: (k: string) => dados.get(k) ?? null,
      setItem: (k: string, v: string) => void dados.set(k, v),
      removeItem: (k: string) => void dados.delete(k),
    },
  })
  try {
    testar(dados)
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: original })
  }
}

describe('rascunhos abertos', () => {
  it('entende as chaves dos formulários e sabe onde continuar', () => {
    expect(interpretarChave('mapa-burger-rascunho-fechamento')).toMatchObject({ tipo: 'fechamento', link: '/novo?turno=manha', edicao: false })
    expect(interpretarChave('mapa-burger-rascunho-fechamento-dia-2026-11-02')).toMatchObject({ link: '/novo?data=2026-11-02&turno=manha', edicao: false })
    expect(interpretarChave(`mapa-burger-rascunho-fechamento-${id}`)).toMatchObject({ link: `/fechamento/${id}/editar`, edicao: true, registroId: id })
    expect(interpretarChave('mapa-burger-rascunho-relatorio-novo')).toMatchObject({ tipo: 'relatorio', link: '/relatorios/novo?turno=manha', edicao: false })
    expect(interpretarChave('mapa-burger-rascunho-relatorio-novo-2026-11-02')).toMatchObject({ link: '/relatorios/novo?data=2026-11-02&turno=manha' })
    expect(interpretarChave(`mapa-burger-rascunho-relatorio-${id}`)).toMatchObject({ link: `/relatorios/${id}`, edicao: true })
    expect(interpretarChave('mapa-burger-rascunho-relatorio-do-dia-2026-11-07')).toMatchObject({
      tipo: 'relatorio',
      link: '/relatorios/novo?data=2026-11-07&turno=manha',
      dia: '2026-11-07',
    })
    expect(interpretarChave('mapa-burger-rascunho-fechamento-do-dia-2026-11-07')).toMatchObject({ tipo: 'fechamento', link: '/novo?data=2026-11-07&turno=manha' })
    // noite: chave com "-noite" no fim; o link não precisa dizer o turno (é o único em uso)
    expect(interpretarChave('mapa-burger-rascunho-fechamento-do-dia-2026-11-07-noite')).toMatchObject({
      tipo: 'fechamento', link: '/novo?data=2026-11-07', turno: 'noite', dia: '2026-11-07',
    })
    expect(interpretarChave('mapa-burger-rascunho-relatorio-do-dia-2026-11-07-noite')).toMatchObject({
      tipo: 'relatorio', link: '/relatorios/novo?data=2026-11-07', turno: 'noite',
    })
    expect(interpretarChave('mapa-burger-rascunho-relatorio-do-dia-2026-11-07-tarde')).toBeNull()
    expect(interpretarChave('mapa-burger-rascunho-teste')).toBeNull()
    expect(interpretarChave('mapa-burger-rascunho-fechamento-dia-lixo')).toBeNull()
  })

  it('rascunho só com a data (nada preenchido) não conta como em andamento', () => {
    const vazio = {
      data: '2026-11-05',
      lc: { dinheiroAbertura: 0, pix: 0 },
      sangrias: [{ valor: 0, motivo: ' ', tipo: 'compra' }],
      ajuste: { tipo: null, valor: 0 },
      estoqueQuente: { itens: [{ produto: 'Coca KS', quantidade: 0 }] },
      imagem1: null,
    }
    expect(temConteudo(vazio)).toBe(false)
    expect(temConteudo({ ...vazio, lc: { dinheiroAbertura: 0, pix: 12.5 } })).toBe(true)
    expect(temConteudo({ ...vazio, funcionariosQueComeram: ['Neto'] })).toBe(true)
    // Só o nome de quem está fechando ainda não é trabalho para continuar depois.
    expect(temConteudo({ ...vazio, responsavel: 'Brenner' })).toBe(false)
  })

  it('mesma chave no aparelho e na nuvem: fica o mais recente', () => {
    const r = (salvoEm: string, data = '2026-11-05'): RascunhoAberto => ({
      tipo: 'relatorio', chave: 'mapa-burger-rascunho-relatorio-novo', link: '/relatorios/novo', edicao: false, data, salvoEm, dados: {},
    })
    const juntos = juntarRascunhos([r('2026-11-05T10:00:00Z')], [r('2026-11-05T12:00:00Z')])
    expect(juntos).toHaveLength(1)
    expect(juntos[0].salvoEm).toBe('2026-11-05T12:00:00Z')
  })

  it('rascunho sincronizado: só aparece com algo não salvo e, se o dia já tem registro, abre o registro', () => {
    comAparelho((dados) => {
      const v2 = (pendente: boolean, banco: { id: string } | null, conteudo: object) =>
        JSON.stringify({ v: 2, conteudo, base: null, versaoRascunho: null, banco, pendente, salvoEm: '2026-11-07T15:00:00.000Z' })
      dados.set('mapa-burger-rascunho-relatorio-do-dia-2026-11-07', v2(true, null, { data: '2026-11-07', estragou: ['2 pães'] }))
      dados.set('mapa-burger-rascunho-fechamento-do-dia-2026-11-07', v2(true, { id }, { data: '2026-11-07', lc: { pix: 10 } }))
      dados.set('mapa-burger-rascunho-relatorio-do-dia-2026-11-06', v2(false, { id }, { data: '2026-11-06' }))
      const lista = rascunhosDoAparelho()
      expect(lista).toHaveLength(2)
      expect(lista.find((r) => r.tipo === 'relatorio')).toMatchObject({ data: '2026-11-07', edicao: false, link: '/relatorios/novo?data=2026-11-07&turno=manha' })
      expect(lista.find((r) => r.tipo === 'fechamento')).toMatchObject({ edicao: true, registroId: id, link: `/fechamento/${id}/editar`, dados: { lc: { pix: 10 } } })
    })
  })

  it('só o que ainda não chegou à nuvem se perderia ao sair', () => {
    comAparelho((dados) => {
      const foto = 'data:image/jpeg;base64,AAAA'
      const v2 = (conteudo: object, base: object | null) =>
        JSON.stringify({ v: 2, conteudo, base, versaoRascunho: null, banco: null, pendente: true, salvoEm: '2026-11-07T15:00:00.000Z' })
      const chave = (dia: string) => `mapa-burger-rascunho-fechamento-do-dia-${dia}-noite`
      // Na nuvem, no lugar da foto fica a assinatura dela: é o mesmo conteúdo.
      dados.set(chave('2026-11-05'), v2({ data: '2026-11-05', lc: { pix: 10 }, imagem1: foto }, { data: '2026-11-05', lc: { pix: 10 }, imagem1: assinaturaFoto(foto) }))
      dados.set(chave('2026-11-06'), v2({ data: '2026-11-06', lc: { pix: 25 } }, { data: '2026-11-06', lc: { pix: 10 } }))
      dados.set(chave('2026-11-07'), v2({ data: '2026-11-07', lc: { pix: 5 } }, null))
      expect(rascunhosSoDesteAparelho().map((r) => r.data).sort()).toEqual(['2026-11-06', '2026-11-07'])
    })
  })
})
