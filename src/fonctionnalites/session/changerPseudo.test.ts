import { focusManager } from '@tanstack/vue-query'
import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FauxBack } from '../../../tests/faux-back'
import { monterApplication, type ApplicationMontee } from '../../../tests/monter-application'
import { creerStubFauxBack, type StubApi } from '../../../tests/stub-api'
import { CLE_JOUEUR, CLE_PSEUDO, lireDernierPseudo, lireIdJoueur } from './stockage'

// Changer de pseudo, meme dans une salle (PUT /moi/pseudo) : routeur, stores, cache, garde et session REELS, faux back.
let app: ApplicationMontee | null = null

afterEach(() => {
  app?.demonter()
  app = null
  focusManager.setFocused(undefined)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const CODE = 'K7M2QX'

function joueurConnu(back: FauxBack, pseudo: string): string {
  const id = back.ajouterJoueur(pseudo)
  localStorage.setItem(CLE_JOUEUR, id)
  localStorage.setItem(CLE_PSEUDO, pseudo)
  return id
}

function entrer(back: FauxBack, id: string, code: string) {
  back.traiter({
    methode: 'POST',
    chemin: `/api/v1/salles/${code}/rejoindre`,
    authorization: `Bearer ${id}`,
    corps: null,
  })
}

async function monter(
  back: FauxBack,
  adresse: string,
): Promise<{ app: ApplicationMontee; stub: StubApi }> {
  const stub = creerStubFauxBack(back)
  app = await monterApplication(stub, adresse)
  return { app, stub }
}

/** Un joueur dans une salle avec Tom et Max, Lea en 3e place. */
async function dansUneSalle(pseudos: string[] = ['Tom', 'Max']) {
  const back = new FauxBack()
  const id = joueurConnu(back, 'Léa')
  back.ajouterSalle(CODE, pseudos)
  entrer(back, id, CODE)
  const monte = await monter(back, `/salle/${CODE}`)
  await vi.waitFor(() => expect(monte.app.page.text()).toContain('3 joueurs sur 8'))
  return { back, id, ...monte }
}

const dialogue = () => {
  const boite = app?.page.get('dialog[aria-label="Changer de pseudo"]')
  if (!boite) throw new Error('Dialogue introuvable')
  return boite
}
const champ = () => dialogue().get('input')
const valeur = () => (champ().element as HTMLInputElement).value
const ouvert = () => dialogue().attributes('open') !== undefined
const pseudos = () =>
  app?.page
    .get('ul')
    .findAll('bdi')
    .map((b) => b.text())

async function ouvrirDepuisLaListe() {
  await app?.page.get('ul button').trigger('click')
  await flushPromises()
}

async function saisirEtValider(texte: string) {
  await champ().setValue(texte)
  await dialogue().get('form').trigger('submit')
  await flushPromises()
}

describe('dans une salle', () => {
  it('toucher son propre nom ouvre « Changer de pseudo », champ rempli, un seul bouton principal', async () => {
    await dansUneSalle()
    expect(ouvert()).toBe(false)

    await ouvrirDepuisLaListe()

    expect(ouvert()).toBe(true)
    expect(dialogue().get('h2').text()).toBe('Changer de pseudo')
    expect(valeur()).toBe('Léa')
    expect(document.activeElement).toBe(champ().element)
    expect(
      dialogue()
        .findAll('button')
        .map((b) => b.text()),
    ).toEqual(['Enregistrer', 'Annuler'])
  })

  it("seule la ligne « toi » est touchable, et son nom accessible dit ce qu'elle fait", async () => {
    const { app: courante } = await dansUneSalle()
    expect(courante.page.get('ul').findAll('button')).toHaveLength(1)
    expect(courante.page.get('ul button').text()).toContain('Léa')
    expect(courante.page.get('ul button').text()).toContain('toi')
    expect(courante.page.get('ul button .sr-only').text()).toBe('Changer de pseudo')
  })

  it('renomme : un seul appel, meme place, aucun appel de plus, pseudo garde pour la prochaine fois', async () => {
    const { stub, back, id } = await dansUneSalle()
    stub.appels.length = 0
    await ouvrirDepuisLaListe()

    await saisirEtValider('  Léa la boss ')

    // Then un seul PUT, avec le pseudo rogne ; ni relecture de `moi` ni de la salle
    expect(stub.appels).toEqual(['PUT /api/v1/moi/pseudo'])
    expect(stub.corps.at(-1)).toEqual({ pseudo: 'Léa la boss' })
    // la place ne bouge pas (3e), le dialogue se ferme, une phrase l'annonce
    expect(pseudos()).toEqual(['Tom', 'Max', 'Léa la boss'])
    expect(ouvert()).toBe(false)
    expect(app?.page.get('[role="status"][aria-live="polite"]').text()).toBe('Pseudo changé.')
    // les caches et le stockage ont suivi, l'uuid n'a pas bouge
    expect(app?.queryClient.getQueryData<{ pseudo: string }>(['moi'])?.pseudo).toBe('Léa la boss')
    expect(lireDernierPseudo()).toBe('Léa la boss')
    expect(lireIdJoueur()).toBe(id)
    expect(back.joueurs.get(id)).toBe('Léa la boss')
  })

  it("un double toucher sur « Enregistrer » ne renomme qu'une fois", async () => {
    const { stub } = await dansUneSalle()
    await ouvrirDepuisLaListe()
    await champ().setValue('Léo')
    const formulaire = dialogue().get('form')
    await Promise.all([formulaire.trigger('submit'), formulaire.trigger('submit')])
    await flushPromises()
    expect(stub.appels.filter((a) => a === 'PUT /api/v1/moi/pseudo')).toHaveLength(1)
  })

  it('changer seulement la casse de son pseudo est permis', async () => {
    await dansUneSalle()
    await ouvrirDepuisLaListe()
    await saisirEtValider('LÉA')
    expect(pseudos()).toEqual(['Tom', 'Max', 'LÉA'])
    expect(ouvert()).toBe(false)
  })

  it('un pseudo deja pris par un autre : le texte se lit sous le champ, rien ne change, le champ reste ouvert', async () => {
    const { back, id } = await dansUneSalle()
    await ouvrirDepuisLaListe()

    await saisirEtValider('MAX')

    expect(ouvert()).toBe(true)
    expect(champ().attributes('aria-invalid')).toBe('true')
    const texte = dialogue().get('[role="alert"]').text()
    expect(texte).toContain('Quelqu’un a déjà ce pseudo dans cette salle.')
    expect(texte).toContain('Ton pseudo n’a pas changé.')
    expect(texte).toContain('Choisis-en un autre.')
    // ce n'est pas le texte de l'arrivee : on n'invite pas a « entrer »
    expect(texte).not.toContain('entrer')
    expect(valeur()).toBe('MAX')
    expect(pseudos()).toEqual(['Tom', 'Max', 'Léa'])
    expect(back.joueurs.get(id)).toBe('Léa')

    // En proposer un autre marche ; l'ancien texte disparait
    await saisirEtValider('Maxine')
    expect(ouvert()).toBe(false)
    expect(pseudos()).toEqual(['Tom', 'Max', 'Maxine'])
  })

  it('un pseudo libere par un autre peut etre repris tout de suite', async () => {
    const { back } = await dansUneSalle()
    const max = back.salles.get(CODE)?.membres.find((m) => m.pseudo === 'Max')
    if (max) back.oublier(max.id)
    await ouvrirDepuisLaListe()
    await saisirEtValider('Max')
    expect(pseudos()).toEqual(['Tom', 'Max'])
    expect(ouvert()).toBe(false)
  })

  it('un pseudo trop court est refuse sans appel, le texte reste', async () => {
    const { stub } = await dansUneSalle()
    stub.appels.length = 0
    await ouvrirDepuisLaListe()
    await saisirEtValider('L')
    expect(stub.appels).toEqual([])
    expect(dialogue().text()).toContain('Choisis un pseudo de 2 à 20 caractères.')
    expect(valeur()).toBe('L')
    expect(ouvert()).toBe(true)
  })

  it('un refus du back (422) se lit sous le champ', async () => {
    const { back } = await dansUneSalle()
    await ouvrirDepuisLaListe()
    back.forcerErreur = { statut: 422, corps: { error: { message: 'PSEUDO_INVALIDE' } } }
    await saisirEtValider('Nouveau')
    expect(dialogue().get('[role="alert"]').text()).toContain('Ce pseudo ne convient pas.')
    expect(valeur()).toBe('Nouveau')
  })

  it('le meme pseudo ferme le dialogue sans rien appeler', async () => {
    const { stub } = await dansUneSalle()
    stub.appels.length = 0
    await ouvrirDepuisLaListe()
    await saisirEtValider('Léa')
    expect(stub.appels).toEqual([])
    expect(ouvert()).toBe(false)
  })

  it('« Annuler » et Echap ferment sans rien appeler, et le dialogue se rouvre propre', async () => {
    const { stub } = await dansUneSalle()
    stub.appels.length = 0
    await ouvrirDepuisLaListe()
    await champ().setValue('Brouillon')
    await dialogue().findAll('button').at(-1)?.trigger('click')
    expect(ouvert()).toBe(false)

    await ouvrirDepuisLaListe()
    expect(valeur()).toBe('Léa')
    await dialogue().trigger('cancel')
    expect(ouvert()).toBe(false)
    expect(stub.appels).toEqual([])
  })

  it('beaucoup de monde (429) : un panneau avec le delai, « Reessayer » attend', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    const { back } = await dansUneSalle()
    await ouvrirDepuisLaListe()
    back.forcerErreur = {
      statut: 429,
      corps: { error: { message: 'TROP_DE_REQUETES' } },
      entetes: { 'Retry-After': '12' },
    }
    await saisirEtValider('Léo')
    await vi.advanceTimersByTimeAsync(0)
    expect(dialogue().text()).toContain('Réessaie dans 12 secondes.')
    expect(dialogue().get('[role="alert"] button').attributes('disabled')).toBeDefined()
    expect(ouvert()).toBe(true)

    back.forcerErreur = null
    await vi.advanceTimersByTimeAsync(12000)
    await dialogue().get('[role="alert"] button').trigger('click')
    await vi.advanceTimersByTimeAsync(0)
    await flushPromises()
    expect(pseudos()).toEqual(['Tom', 'Max', 'Léo'])
  })

  it('un pseudo piege reste du texte dans la liste', async () => {
    await dansUneSalle()
    await ouvrirDepuisLaListe()
    await saisirEtValider('<b>x</b>')
    expect(pseudos()).toContain('<b>x</b>')
    expect(app?.page.find('ul b').exists()).toBe(false)
  })

  it("une fin de session (401) pendant l'enregistrement ramene au pseudo, une seule fois", async () => {
    const { back, id } = await dansUneSalle()
    await ouvrirDepuisLaListe()
    back.oublier(id)
    await champ().setValue('Léo')
    await dialogue().get('form').trigger('submit')
    await flushPromises()
    await app?.attendre()
    expect(lireIdJoueur()).toBeNull()
    await vi.waitFor(() => expect(app?.router.currentRoute.value.path).toBe('/pseudo'))
    expect(app?.page.text()).toContain('On ne te reconnaît plus.')
  })
})

describe('voir les autres changer', () => {
  it("un autre membre se renomme : meme place, annonce « s'appelle maintenant », ni depart ni arrivee", async () => {
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'],
    })
    const { back, app: courante } = await dansUneSalle()
    const tom = back.salles.get(CODE)?.membres.find((m) => m.pseudo === 'Tom')
    if (!tom) throw new Error('Tom introuvable')
    back.traiter({
      methode: 'PUT',
      chemin: '/api/v1/moi/pseudo',
      authorization: `Bearer ${tom.id}`,
      corps: { pseudo: 'Thomas' },
    })

    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()

    expect(pseudos()).toEqual(['Thomas', 'Max', 'Léa'])
    expect(courante.page.get('[role="status"][aria-live="polite"]').text()).toBe(
      'Tom s’appelle maintenant Thomas.',
    )
  })

  it("le changement fait dans un autre onglet est repris (le pseudo du joueur change a l'accueil)", async () => {
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    const { app: courante } = await monter(back, '/')
    await vi.waitFor(() => expect(courante.page.get('h1').text()).toBe('Salut Léa'))

    // Un autre onglet renomme le joueur puis ecrit le pseudo dans le stockage : cet onglet relit `moi`
    back.traiter({
      methode: 'PUT',
      chemin: '/api/v1/moi/pseudo',
      authorization: `Bearer ${id}`,
      corps: { pseudo: 'Léa2' },
    })
    localStorage.setItem(CLE_PSEUDO, 'Léa2')
    window.dispatchEvent(
      new StorageEvent('storage', { key: CLE_PSEUDO, oldValue: 'Léa', newValue: 'Léa2' }),
    )
    await flushPromises()
    await vi.waitFor(() => expect(courante.page.get('h1').text()).toBe('Salut Léa2'))
  })
})

describe('hors salle (accueil)', () => {
  async function surAccueil() {
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    const monte = await monter(back, '/')
    await vi.waitFor(() => expect(monte.app.page.get('h1').text()).toBe('Salut Léa'))
    return { back, id, ...monte }
  }

  it('un bouton discret « Changer de pseudo » sous « Salut Léa »', async () => {
    const { app: courante } = await surAccueil()
    const boutons = courante.page.findAll('button').map((b) => b.text())
    expect(boutons).toContain('Changer de pseudo')
    expect(courante.page.findAll('h1')).toHaveLength(1)
  })

  it('renomme sans salle : un seul appel, « Salut » suit, aucune lecture de salle', async () => {
    const { app: courante, stub, back, id } = await surAccueil()
    stub.appels.length = 0
    const bouton = courante.page.findAll('button').find((b) => b.text() === 'Changer de pseudo')
    await bouton?.trigger('click')
    await flushPromises()
    expect(valeur()).toBe('Léa')

    await saisirEtValider('Léo')

    expect(stub.appels).toEqual(['PUT /api/v1/moi/pseudo'])
    expect(courante.page.get('h1').text()).toBe('Salut Léo')
    expect(ouvert()).toBe(false)
    expect(back.joueurs.get(id)).toBe('Léo')
    expect(lireDernierPseudo()).toBe('Léo')
  })

  it('le pseudo change servira pour la prochaine salle', async () => {
    const { app: courante, back } = await surAccueil()
    const bouton = courante.page.findAll('button').find((b) => b.text() === 'Changer de pseudo')
    await bouton?.trigger('click')
    await flushPromises()
    await saisirEtValider('Léo')

    const creer = courante.page.findAll('button').find((b) => b.text() === 'Créer une salle')
    await creer?.trigger('click')
    await flushPromises()
    await vi.waitFor(() => expect(courante.page.text()).toContain('1 joueur sur 8'))
    expect(courante.page.get('ul').text()).toContain('Léo')
    expect(back.salles.get(CODE)?.membres.map((m) => m.pseudo)).toEqual(['Léo'])
  })
})
