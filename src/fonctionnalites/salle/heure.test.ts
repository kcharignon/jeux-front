// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { formaterHeure, heureDeFermeture } from './heure'

describe('formaterHeure', () => {
  it.each([
    [new Date(2026, 11, 20, 22, 30), '22 h 30'],
    [new Date(2026, 11, 20, 9, 5), '9 h 05'],
    [new Date(2026, 11, 20, 9, 0), '9 h'],
    [new Date(2026, 11, 20, 0, 0), '0 h'],
  ])('%s -> %s', (date, attendu) => {
    expect(formaterHeure(date)).toBe(attendu)
  })

  it('lit la date du back en heure locale, et ignore une date illisible', () => {
    const date = new Date(2026, 11, 20, 22, 30)
    expect(heureDeFermeture(date.toISOString())).toBe('22 h 30')
    expect(heureDeFermeture('pas une date')).toBeNull()
  })
})
