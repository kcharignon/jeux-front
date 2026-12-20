// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { longueurPseudo, normaliserPseudo, pseudoAcceptable } from './pseudo'

describe('pseudo', () => {
  it('normalise : NFC, bords et espaces repetes', () => {
    expect(normaliserPseudo('  Le\u0301a   la   rousse ')).toBe('Léa la rousse')
  })

  it('compte en points de code, pas en unites UTF-16', () => {
    expect(longueurPseudo('😀😀😀')).toBe(3)
    expect('😀😀😀'.length).toBe(6)
    expect(pseudoAcceptable('😀'.repeat(20))).toBe(true)
    expect(pseudoAcceptable('😀'.repeat(21))).toBe(false)
  })

  it('accepte de 2 a 20 caracteres', () => {
    expect(pseudoAcceptable('A')).toBe(false)
    expect(pseudoAcceptable('Al')).toBe(true)
    expect(pseudoAcceptable('a'.repeat(20))).toBe(true)
    expect(pseudoAcceptable('a'.repeat(21))).toBe(false)
    expect(pseudoAcceptable('')).toBe(false)
  })
})
