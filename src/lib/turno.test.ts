import { afterEach, describe, expect, it, vi } from 'vitest'
import { diaAoTrocarTurno, diaDoTurno, noitePassouDaMeiaNoite } from './turno'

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

describe('na madrugada', () => {
  afterEach(() => vi.useRealTimers())

  it('trocar de manhã para noite volta para a noite em andamento (e não mexe em dia antigo)', () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 4, 0, 20) })
    expect(noitePassouDaMeiaNoite()).toBe(true)
    expect(diaAoTrocarTurno('2026-11-04', 'noite')).toBe('2026-11-03')
    expect(diaAoTrocarTurno('2026-11-01', 'noite')).toBe('2026-11-01')
    expect(diaAoTrocarTurno('2026-11-03', 'manha')).toBe('2026-11-03')
  })

  it('no resto do dia, trocar de turno mantém a data', () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 4, 20, 0) })
    expect(noitePassouDaMeiaNoite()).toBe(false)
    expect(diaAoTrocarTurno('2026-11-04', 'noite')).toBe('2026-11-04')
  })
})
