import { describe, expect, it } from 'vitest'
import { mudancasFechamento } from './auditoria'
import type { RegistroAuditoria } from '../types/fechamento'

const VALORES = [
  'dinheiro_abertura', 'dinheiro_fechamento', 'pix_lc', 'debito_lc', 'credito_lc', 'consumo_loja', 'a_prazo', 'ticket', 'pix_brendi', 'debito_brendi',
  'credito_brendi', 'credito_online_brendi', 'dinheiro_brendi', 'total_lc_sistema', 'total_vendas_lc', 'ajuste_valor', 'diferenca_final', 'suprimento',
]
const linha = Object.fromEntries(VALORES.map((v) => [v, 0]))
const registro = (antes: Record<string, unknown>, depois: Record<string, unknown>) =>
  ({ id: 1, operacao: 'update', antes: { ...linha, ...antes }, depois: { ...linha, ...depois } }) as unknown as RegistroAuditoria

describe('histórico de alterações do fechamento', () => {
  it('diz o que mudou, inclusive quando só o print foi trocado', () => {
    expect(mudancasFechamento(registro({ responsavel: 'Neto' }, { responsavel: 'Diogo' }))).toEqual(['Quem fechou o caixa: Neto → Diogo'])
    expect(mudancasFechamento(registro({ responsavel: 'Neto' }, { responsavel: 'Neto', imagens_alteradas: true }))).toEqual(['Prints alterados'])
  })
})
