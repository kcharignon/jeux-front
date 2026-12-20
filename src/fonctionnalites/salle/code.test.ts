// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { ALPHABET_CODE_SALLE, estCodeSalleValide, normaliserCodeSalle } from './code'

describe('code de salle', () => {
  it("n'a ni 0, ni O, ni 1, ni I, ni L (confondus a l'oral)", () => {
    expect(ALPHABET_CODE_SALLE).toHaveLength(31)
    expect(ALPHABET_CODE_SALLE).not.toMatch(/[01OIL]/)
  })

  it("accepte six caracteres de l'alphabet", () => {
    expect(estCodeSalleValide('K7M2QX')).toBe(true)
    expect(estCodeSalleValide('K7M2Q')).toBe(false)
    expect(estCodeSalleValide('K7M2QXX')).toBe(false)
    expect(estCodeSalleValide('K7M2QO')).toBe(false)
    expect(estCodeSalleValide('k7m2qx')).toBe(false)
  })

  it('met en majuscules, ignore espaces et tirets, coupe a six', () => {
    expect(normaliserCodeSalle(' k7m-2qx ')).toBe('K7M2QX')
    expect(normaliserCodeSalle('k7m2qxabc')).toBe('K7M2QX')
    expect(normaliserCodeSalle('')).toBe('')
  })
})
