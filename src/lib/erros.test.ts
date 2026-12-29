import { describe, expect, it } from 'vitest'
import { ErroAmigavel, mensagemErro, mensagemErroDepoisDeCopiar } from './erros'

describe('mensagens de erro', () => {
  it('traduz os erros mais comuns do banco e da internet', () => {
    expect(mensagemErro({ message: 'TypeError: Failed to fetch' })).toMatch(/Sem conexão/)
    expect(mensagemErro({ code: '23505', message: 'duplicate key' })).toMatch(/Já existe/)
    expect(mensagemErro({ code: '22003', message: 'numeric field overflow' })).toMatch(/zeros a mais/)
    expect(mensagemErro({ code: '23514', message: 'violates check constraint suprimento_obs' })).toMatch(/suprimento precisa/)
    expect(mensagemErro(new ErroAmigavel('Pronto.'))).toBe('Pronto.')
    expect(mensagemErro(null, 'Padrão.')).toBe('Padrão.')
  })

  it('copiou a mensagem e não conseguiu salvar: diz as duas coisas, sem "nada foi salvo"', () => {
    expect(mensagemErroDepoisDeCopiar({ message: 'Failed to fetch' }, 'Não consegui salvar.')).toBe(
      'A mensagem foi copiada, mas não deu para salvar tudo. Sem conexão com a internet. Confira a conexão e tente de novo.',
    )
  })

  it('arquivo da versão antiga (depois de atualizar o sistema) não aparece como "sem internet"', () => {
    const e = new TypeError('Failed to fetch dynamically imported module: https://x/assets/pdf-abc.js')
    expect(mensagemErro(e)).toMatch(/O sistema foi atualizado/)
    expect(mensagemErro(new TypeError('Importing a module script failed.'))).toMatch(/O sistema foi atualizado/)
  })
})
