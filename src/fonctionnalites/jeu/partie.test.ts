import { describe, expect, it } from 'vitest'

import { trait } from '../../../tests/dessin'
import { EVA, LEA, vueDePartie } from '../../../tests/vue-de-partie'
import {
  classerParPoints,
  feuillePleine,
  fusionnerPseudos,
  indiceEspace,
  libellePoints,
  mesTentatives,
  nombreDeLettres,
  pseudoDe,
  secondesRestantes,
  texteDAnnonce,
} from './partie'

// Les petits calculs de l'ecran de « Dessine des mots » : purs, sans Vue ni reseau.

describe('secondesRestantes', () => {
  it('arrondit au-dessus, ne descend jamais sous zero, et se tait sans echeance', () => {
    expect(secondesRestantes(10_000, 7_001)).toBe(3)
    expect(secondesRestantes(10_000, 7_000)).toBe(3)
    expect(secondesRestantes(10_000, 9_999)).toBe(1)
    expect(secondesRestantes(10_000, 10_000)).toBe(0)
    expect(secondesRestantes(10_000, 20_000)).toBe(0)
    expect(secondesRestantes(null, 5)).toBeNull()
  })
})

describe('l’indice', () => {
  it('compte les lettres (les _), pas les traits d’union', () => {
    expect(nombreDeLettres('___-___')).toBe(6)
    expect(nombreDeLettres('_')).toBe(1)
  })
  it('met un blanc entre chaque signe pour la lecture a l’oeil', () => {
    expect(indiceEspace('__-_')).toBe('_ _ - _')
  })
})

describe('feuillePleine', () => {
  it('est pleine a 400 actions, d’importe lesquelles', () => {
    const annulations = Array.from({ length: 400 }, () => ({ op: 'annuler' as const }))
    expect(feuillePleine(annulations)).toBe(true)
    expect(feuillePleine(annulations.slice(1))).toBe(false)
  })
  it('est pleine a 4 000 points de trait ; les autres actions ne comptent pas de points', () => {
    const gros = trait(
      Array.from({ length: 400 }, (_, i) => [i % 300, 5] as const),
      { id: 1 },
    )
    expect(feuillePleine(Array.from({ length: 10 }, () => gros))).toBe(true)
    expect(feuillePleine(Array.from({ length: 9 }, () => gros))).toBe(false)
    expect(feuillePleine([{ op: 'annuler' }, { op: 'remplir', x: 1, y: 1, couleur: 2 }])).toBe(
      false,
    )
  })
})

describe('les pseudos', () => {
  const joueurs = [
    { id: LEA, pseudo: 'Léa', estHote: true, estMoi: true },
    { id: EVA, pseudo: 'Eva', estHote: false, estMoi: false },
  ]
  it('garde ceux des joueurs partis et prend le pseudo le plus recent', () => {
    const avant = fusionnerPseudos(new Map(), joueurs)
    const apres = fusionnerPseudos(avant, [{ ...joueurs[0]!, pseudo: 'Léa B.' }])
    expect([...apres]).toEqual([
      [LEA, 'Léa B.'],
      [EVA, 'Eva'],
    ])
  })
  it('« Un joueur » quand on ne connait personne, ou qu’il n’y a personne', () => {
    const connus = fusionnerPseudos(new Map(), joueurs)
    expect(pseudoDe(connus, EVA)).toBe('Eva')
    expect(pseudoDe(connus, 'ZZZZZZZZ')).toBe('Un joueur')
    expect(pseudoDe(connus, null)).toBe('Un joueur')
  })
})

describe('le reste', () => {
  it('« point » au singulier seulement pour un', () => {
    expect(libellePoints(0)).toBe('0 points')
    expect(libellePoints(1)).toBe('1 point')
    expect(libellePoints(84)).toBe('84 points')
  })
  it('classe les joueurs du plus de points au moins, a egalite dans l’ordre de la partie', () => {
    const vue = vueDePartie({
      joueurs: [
        { id: LEA, points: 10, aTrouve: false },
        { id: EVA, points: 30, aTrouve: false },
        { id: 'MEMBREAB', points: 10, aTrouve: false },
      ],
    })
    expect(classerParPoints(vue.joueurs).map((j) => j.id)).toEqual([EVA, LEA, 'MEMBREAB'])
  })
  it('ajoute mes tentatives en attente a celles de la vue', () => {
    const vue = vueDePartie({ mesTentatives: [{ texte: 'a', trouve: false }] })
    expect(mesTentatives(vue, [{ texte: 'b', trouve: true }]).map((t) => t.texte)).toEqual([
      'a',
      'b',
    ])
  })
  it('annonce sans jamais citer le mot, et ne redit pas mon propre « a trouve »', () => {
    const pseudos = new Map([[EVA, 'Eva']])
    expect(texteDAnnonce({ n: 1, nom: 'joueur.a_trouve', joueur: EVA }, pseudos, LEA)).toBe(
      'Eva a trouvé.',
    )
    expect(texteDAnnonce({ n: 2, nom: 'joueur.a_trouve', joueur: LEA }, pseudos, LEA)).toBe('')
    expect(texteDAnnonce({ n: 3, nom: 'tentative.resultat', trouve: false }, pseudos, LEA)).toBe(
      'Pas ça.',
    )
    expect(texteDAnnonce({ n: 4, nom: 'tentative.resultat', trouve: true }, pseudos, LEA)).toBe(
      'Bravo, tu as trouvé.',
    )
  })
})
