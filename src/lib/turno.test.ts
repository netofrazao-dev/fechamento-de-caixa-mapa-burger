import { afterEach, describe, expect, it, vi } from 'vitest'
import { diaDoTurno, hojeDaLoja, mesDaLoja, noitePassouDaMeiaNoite, parametroTurno, turnoDoFormulario } from './turno'

describe('dia do turno', () => {
  it('a noite que passa da meia-noite continua no dia em que começou, até as 5h', () => {
    expect(diaDoTurno('noite', new Date(2026, 10, 3, 23, 50))).toBe('2026-11-03')
    expect(diaDoTurno('noite', new Date(2026, 10, 4, 0, 0))).toBe('2026-11-03')
    expect(diaDoTurno('noite', new Date(2026, 10, 4, 4, 59))).toBe('2026-11-03')
    expect(diaDoTurno('noite', new Date(2026, 10, 4, 5, 0))).toBe('2026-11-04')
  })

  it('vale também na virada do mês e do ano', () => {
    expect(diaDoTurno('noite', new Date(2026, 11, 1, 0, 20))).toBe('2026-11-30')
    expect(diaDoTurno('noite', new Date(2027, 0, 1, 1, 0))).toBe('2026-12-31')
  })

  it('a manhã segue sempre o calendário', () => {
    expect(diaDoTurno('manha', new Date(2026, 10, 4, 0, 20))).toBe('2026-11-04')
    expect(diaDoTurno('manha', new Date(2026, 10, 4, 14, 0))).toBe('2026-11-04')
  })
})

describe('"hoje" para a loja', () => {
  afterEach(() => vi.useRealTimers())

  it('na madrugada ainda é o dia em que a noite começou', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 1, 0, 20) })
    expect(noitePassouDaMeiaNoite()).toBe(true)
    expect(hojeDaLoja()).toBe('2026-11-30')
    expect(mesDaLoja()).toBe('2026-11')
  })

  it('no resto do dia é o do calendário', () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 4, 20, 0) })
    expect(noitePassouDaMeiaNoite()).toBe(false)
    expect(hojeDaLoja()).toBe('2026-11-04')
  })
})

describe('turno do formulário', () => {
  it('tudo que é novo é da noite', () => {
    expect(turnoDoFormulario('dono', null)).toBe('noite')
    expect(turnoDoFormulario('dono', 'noite')).toBe('noite')
    expect(turnoDoFormulario('noite', null)).toBe('noite')
  })

  it('só o dono abre um dia antigo da manhã, pelo link', () => {
    expect(turnoDoFormulario('dono', 'manha')).toBe('manha')
    expect(turnoDoFormulario('noite', 'manha')).toBe('noite')
  })

  it('o link só leva o turno quando é da manhã', () => {
    expect(parametroTurno('noite')).toBe('')
    expect(parametroTurno('noite', '?')).toBe('')
    expect(parametroTurno('manha')).toBe('&turno=manha')
    expect(parametroTurno('manha', '?')).toBe('?turno=manha')
  })
})
