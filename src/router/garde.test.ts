// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { decideRoute, type Destination, type EtatGarde } from './garde'

const anonyme: EtatGarde = { statut: 'anonyme', salleCourante: null }
const joueur: EtatGarde = { statut: 'joueur', salleCourante: null }
const joueurEnSalle: EtatGarde = { statut: 'joueur', salleCourante: 'K7M2QX' }

const protegee = (path: string, retour?: unknown): Destination => ({ path, public: false, retour })
const ouverte = (path: string, retour?: unknown): Destination => ({ path, public: true, retour })

describe('decideRoute (ADR 0003 point 7)', () => {
  it('mene un anonyme sur une route protegee au pseudo, en gardant la destination', () => {
    expect(decideRoute(anonyme, protegee('/salle/K7M2QX'))).toEqual({
      path: '/pseudo',
      query: { retour: '/salle/K7M2QX' },
    })
  })

  it("mene un anonyme sur l'accueil au pseudo, sans parametre inutile", () => {
    expect(decideRoute(anonyme, protegee('/'))).toEqual({ path: '/pseudo' })
  })

  it('ne garde pas une destination piegee', () => {
    expect(decideRoute(anonyme, protegee('//evil.test'))).toEqual({ path: '/pseudo' })
  })

  it('laisse un anonyme sur une route publique', () => {
    expect(decideRoute(anonyme, ouverte('/pseudo'))).toBeNull()
    expect(decideRoute(anonyme, ouverte('/design'))).toBeNull()
  })

  it('renvoie un joueur qui est sur /pseudo vers /, ou vers sa salle', () => {
    expect(decideRoute(joueur, ouverte('/pseudo'))).toEqual({ path: '/' })
    expect(decideRoute(joueurEnSalle, ouverte('/pseudo'))).toEqual({ path: '/salle/K7M2QX' })
  })

  it("renvoie un joueur qui est sur /pseudo vers la destination demandee (lien d'invitation)", () => {
    expect(decideRoute(joueur, ouverte('/pseudo', '/salle/P4R8TN'))).toEqual({
      path: '/salle/P4R8TN',
    })
    expect(decideRoute(joueurEnSalle, ouverte('/pseudo', '/salle/P4R8TN'))).toEqual({
      path: '/salle/P4R8TN',
    })
  })

  it('ignore un retour piege', () => {
    expect(decideRoute(joueur, ouverte('/pseudo', 'https://evil.test'))).toEqual({ path: '/' })
  })

  it("renvoie un joueur en salle de l'accueil vers sa salle", () => {
    expect(decideRoute(joueurEnSalle, protegee('/'))).toEqual({ path: '/salle/K7M2QX' })
  })

  it("laisse un joueur sur l'accueil ou sur une salle", () => {
    expect(decideRoute(joueur, protegee('/'))).toBeNull()
    expect(decideRoute(joueur, protegee('/salle/K7M2QX'))).toBeNull()
    expect(decideRoute(joueurEnSalle, protegee('/salle/P4R8TN'))).toBeNull()
  })

  it.each([anonyme, joueur, joueurEnSalle])('ne boucle jamais (%o)', (etat) => {
    // Quelle que soit la destination, appliquer la decision a son propre resultat ne redirige plus
    const destinations = ['/', '/pseudo', '/design', '/salle/K7M2QX', '/inconnu', '//evil.test']
    for (const path of destinations) {
      for (const retour of [undefined, '/', '/salle/P4R8TN', '//evil.test']) {
        const cible = (ouvert: boolean) => ({ path, public: ouvert, retour })
        for (const ouvert of [true, false]) {
          const decision = decideRoute(etat, cible(ouvert))
          if (decision === null) continue
          const suivant =
            typeof decision === 'string'
              ? { path: decision }
              : (decision as { path: string; query?: { retour?: string } })
          const publique = suivant.path === '/pseudo' || suivant.path === '/design'
          expect(
            decideRoute(etat, {
              path: suivant.path,
              public: publique,
              retour: suivant.query?.retour,
            }),
          ).toBeNull()
        }
      }
    }
  })
})
