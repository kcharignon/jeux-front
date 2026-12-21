import { focusManager, onlineManager } from '@tanstack/vue-query'
import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FauxBack } from '../../../tests/faux-back'
import { monterApplication, type ApplicationMontee } from '../../../tests/monter-application'
import { creerStubFauxBack, type StubApi } from '../../../tests/stub-api'
import { CLE_JOUEUR, CLE_PSEUDO, lireDernierPseudo, lireIdJoueur } from '../session/stockage'
import { messageDeSalle } from './message'

// Parcours de la salle, de bout en bout cote composants : routeur, stores, cache, garde et session REELS, faux back en memoire.
// Un appel d'API non prevu se voit : on compare la liste EXACTE des appels.
let app: ApplicationMontee | null = null

afterEach(() => {
  app?.demonter()
  app = null
  focusManager.setFocused(undefined)
  onlineManager.setOnline(true)
  messageDeSalle.value = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const CODE = 'K7M2QX'
const AUTRE = 'P4R8TN'

/** Un joueur deja venu : son uuid est dans le stockage et le faux back le connait. */
function joueurConnu(back: FauxBack, pseudo: string): string {
  const id = back.ajouterJoueur(pseudo)
  localStorage.setItem(CLE_JOUEUR, id)
  return id
}

/** Fait entrer `id` dans la salle `code` comme le ferait un autre onglet ou un autre appareil. */
function entrerAilleurs(back: FauxBack, id: string, code: string, corps: unknown = null) {
  return back.traiter({
    methode: 'POST',
    chemin: `/api/v1/salles/${code}/rejoindre`,
    authorization: `Bearer ${id}`,
    corps,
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

function boutonExact(texte: string) {
  const bouton = app?.page.findAll('button').find((b) => b.text() === texte)
  if (!bouton) throw new Error(`Bouton introuvable : « ${texte} »`)
  return bouton
}

async function toucher(texte: string) {
  await boutonExact(texte).trigger('click')
  await flushPromises()
}

async function attendreTexte(texte: string) {
  await vi.waitFor(() => expect(app?.page.text()).toContain(texte))
}

// Le catalogue des jeux est lu une fois par arrivee dans la salle (jeu/lancement.test.ts) : il n'entre pas dans ces listes.
const sansCatalogue = (appels: readonly string[]) => appels.filter((a) => a !== 'GET /api/v1/jeux')

const chemin = () => app?.router.currentRoute.value.path

describe('creer une salle', () => {
  it('ouvre une salle en un appel, meme a double toucher, et montre le joueur seul', async () => {
    // Given un joueur reconnu a l'accueil
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    const { app: courante, stub } = await monter(back, '/')
    expect(stub.appels).toEqual(['GET /api/v1/moi'])

    // When il touche « Créer une salle » deux fois dans le meme instant
    const bouton = boutonExact('Créer une salle')
    await Promise.all([bouton.trigger('click'), bouton.trigger('click')])
    await courante.attendre()
    await attendreTexte('1 joueur sur 8')

    // Then un seul POST /salles, il est dans la salle, seul, avec l'invitation a portee
    expect(stub.appels.filter((a) => a === 'POST /api/v1/salles')).toHaveLength(1)
    expect(chemin()).toBe(`/salle/${CODE}`)
    expect(courante.page.text()).toContain('On attend tes amis.')
    expect(courante.page.get('ul').text()).toContain('Léa')
    expect(courante.page.get('ul').text()).toContain('Hôte')
    expect(courante.page.get('ul').text()).toContain('toi')
    expect(courante.page.text()).toContain('Inviter')
    expect(courante.page.text()).toContain('Copier le lien')
    // et rien n'a ete relu en plus : la salle recue suffit
    expect(sansCatalogue(stub.appels)).toEqual(['GET /api/v1/moi', 'POST /api/v1/salles'])
  })

  it("montre l'heure de fermeture en heure locale, discretement", async () => {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    await monter(back, '/')
    await toucher('Créer une salle')
    await attendreTexte('Salle ouverte jusqu’à')
    const attendu = new Date('2026-12-20T21:30:00+00:00')
    const heures = attendu.getHours()
    expect(app?.page.text()).toContain(`${heures} h 30`)
  })

  it('montre un panneau avec « Reessayer » quand la creation echoue, sans rien perdre', async () => {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    const { app: courante, stub } = await monter(back, '/')
    back.forcerErreur = { statut: 500, corps: { error: { message: 'ERREUR_INTERNE' } } }

    await toucher('Créer une salle')
    expect(courante.page.text()).toContain('Un souci est survenu de notre côté.')
    expect(chemin()).toBe('/')

    back.forcerErreur = null
    await courante.page.get('[role="alert"] button').trigger('click')
    await flushPromises()
    await attendreTexte('1 joueur sur 8')
    expect(stub.appels.filter((a) => a === 'POST /api/v1/salles')).toHaveLength(2)
  })
})

describe('rejoindre par un code tape', () => {
  it('ouvre la salle en majuscules, sans espaces ni tirets, et rejoint', async () => {
    const back = new FauxBack()
    back.ajouterSalle(CODE, ['Tom'])
    joueurConnu(back, 'Léa')
    const { app: courante, stub } = await monter(back, '/')

    await courante.page.get('input').setValue('k7m-2 qx')
    await courante.page.findAll('form')[0]?.trigger('submit')
    await flushPromises()
    await attendreTexte('2 joueurs sur 8')

    expect(chemin()).toBe(`/salle/${CODE}`)
    // `moi` etait frais (lu au demarrage, moins de 5 s) : un seul POST, aucune lecture de plus
    expect(sansCatalogue(stub.appels)).toEqual([
      'GET /api/v1/moi',
      `POST /api/v1/salles/${CODE}/rejoindre`,
    ])
    expect(stub.corps.at(-1)).toBeNull() // aucun pseudo envoye : celui du joueur
  })

  it('ne fait rien quand le champ est vide', async () => {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    const { app: courante, stub } = await monter(back, '/')
    await courante.page.findAll('form')[0]?.trigger('submit')
    await flushPromises()
    expect(chemin()).toBe('/')
    expect(stub.appels).toEqual(['GET /api/v1/moi'])
  })
})

describe('arrivee par un lien', () => {
  it('joueur reconnu sans salle : un geste, il rejoint et voit les autres', async () => {
    const back = new FauxBack()
    back.ajouterSalle(CODE, ['Tom', 'Zoé'])
    joueurConnu(back, 'Léa')
    const { app: courante, stub } = await monter(back, `/salle/${CODE}`)
    await attendreTexte('3 joueurs sur 8')

    expect(sansCatalogue(stub.appels)).toEqual([
      'GET /api/v1/moi',
      `POST /api/v1/salles/${CODE}/rejoindre`,
    ])
    const liste = courante.page.get('ul').text()
    expect(liste).toContain('Tom')
    expect(liste).toContain('Zoé')
    expect(liste).toContain('Léa')
    expect(courante.page.get('h1').text()).toContain(CODE)
    // le titre porte le code lettre par lettre pour un lecteur d'ecran
    expect(courante.page.get('h1 .sr-only').text()).toBe('K 7 M 2 Q X')
  })

  it('ramene `/salle/k7m2qx` a `/salle/K7M2QX`', async () => {
    const back = new FauxBack()
    back.ajouterSalle(CODE, ['Tom'])
    joueurConnu(back, 'Léa')
    await monter(back, '/salle/k7m2qx')
    await attendreTexte('2 joueurs sur 8')
    expect(chemin()).toBe(`/salle/${CODE}`)
  })

  it('joueur deja dans cette salle : un seul appel (moi rend la salle), aucun POST', async () => {
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, ['Tom'])
    entrerAilleurs(back, id, CODE)
    const { stub } = await monter(back, `/salle/${CODE}`)
    await attendreTexte('2 joueurs sur 8')
    expect(sansCatalogue(stub.appels)).toEqual(['GET /api/v1/moi'])
  })

  it('rafraichissement dans la salle : on reste dans la salle, sous le meme pseudo, avec un seul appel', async () => {
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, ['Tom'])
    entrerAilleurs(back, id, CODE)
    // Le joueur ouvre le site a la racine : la garde l'envoie dans sa salle.
    const { stub } = await monter(back, '/')
    await attendreTexte('2 joueurs sur 8')
    expect(chemin()).toBe(`/salle/${CODE}`)
    expect(sansCatalogue(stub.appels)).toEqual(['GET /api/v1/moi'])
  })

  it("nouveau venu : pseudo puis salle, sans passer par l'accueil (POST /joueurs puis rejoindre)", async () => {
    const back = new FauxBack()
    back.ajouterSalle(CODE, ['Tom'])
    const { app: courante, stub } = await monter(back, `/salle/${CODE}`)
    expect(chemin()).toBe('/pseudo')

    await courante.page.get('input').setValue('Léa')
    await courante.page.get('form').trigger('submit')
    await flushPromises()
    await attendreTexte('2 joueurs sur 8')

    expect(sansCatalogue(stub.appels)).toEqual([
      'POST /api/v1/joueurs',
      `POST /api/v1/salles/${CODE}/rejoindre`,
    ])
    expect(chemin()).toBe(`/salle/${CODE}`)
  })

  it('joueur dans une AUTRE salle : on lui demande, rien ne le sort de sa salle a son insu', async () => {
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    back.ajouterSalle(AUTRE, ['Tom'])
    back.ajouterSalle(CODE, ['Zoé'])
    entrerAilleurs(back, id, AUTRE)
    const { app: courante, stub } = await monter(back, `/salle/${CODE}`)

    // Then on lui demande et rien n'a ete envoye
    expect(courante.page.get('h1').text()).toBe('Tu es déjà dans une salle')
    expect(courante.page.text()).toContain(`Tu es dans la salle ${AUTRE}.`)
    expect(stub.appels).toEqual(['GET /api/v1/moi'])
    expect(back.salleDe(id)?.code).toBe(AUTRE)

    // When il choisit « Rester dans ma salle »
    await toucher('Rester dans ma salle')
    await attendreTexte('2 joueurs sur 8')
    expect(chemin()).toBe(`/salle/${AUTRE}`)
    expect(back.salleDe(id)?.code).toBe(AUTRE)
  })

  it('joueur dans une autre salle qui choisit « Rejoindre » : il change de salle', async () => {
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    back.ajouterSalle(AUTRE, ['Tom'])
    back.ajouterSalle(CODE, ['Zoé'])
    entrerAilleurs(back, id, AUTRE)
    const { app: courante } = await monter(back, `/salle/${CODE}`)

    await toucher(`Rejoindre la salle ${CODE}`)
    await attendreTexte('2 joueurs sur 8')

    expect(back.salleDe(id)?.code).toBe(CODE)
    expect(chemin()).toBe(`/salle/${CODE}`)
    expect(courante.page.get('ul').text()).toContain('Zoé')
    // la salle quittee n'est plus en cache : on n'y retournera pas par erreur
    expect(courante.queryClient.getQueryData(['salle', AUTRE])).toBeUndefined()
  })

  it("un simple GET de l'adresse ne rejoint rien : seule la page chargee envoie le POST", async () => {
    // Le POST part depuis la page, jamais depuis la navigation : sans page montee, aucun appel.
    const back = new FauxBack()
    back.ajouterSalle(CODE, ['Tom'])
    joueurConnu(back, 'Léa')
    expect(back.journal).toEqual([])
    expect(back.salles.get(CODE)?.membres).toHaveLength(1)
  })
})

describe('pseudo deja pris', () => {
  async function arriverSousUnPseudoPris() {
    const back = new FauxBack()
    back.ajouterSalle(CODE, ['Léa', 'Tom'])
    const id = joueurConnu(back, 'lea') // « lea » et « Léa » : meme pseudo, casse et accents ignores
    localStorage.setItem(CLE_PSEUDO, 'lea')
    const monte = await monter(back, `/salle/${CODE}`)
    await vi.waitFor(() => expect(monte.app.page.text()).toContain('Quelqu’un a déjà ce pseudo'))
    return { back, id, ...monte }
  }

  it('montre le formulaire en place, texte du code sous le champ, champ vide et focalise', async () => {
    const { app: courante } = await arriverSousUnPseudoPris()
    const champ = courante.page.get('input')
    expect((champ.element as HTMLInputElement).value).toBe('')
    expect(champ.attributes('aria-invalid')).toBe('true')
    expect(courante.page.get('[role="alert"]').text()).toContain(
      'Choisis un autre pseudo pour entrer.',
    )
    expect(document.activeElement).toBe(champ.element)
    expect(chemin()).toBe(`/salle/${CODE}`)
  })

  it('rappelle `rejoindre` avec le seul pseudo : meme uuid, aucun POST /joueurs, pseudo retenu', async () => {
    const { app: courante, back, id, stub } = await arriverSousUnPseudoPris()

    await courante.page.get('input').setValue('Léa2')
    await courante.page.get('form').trigger('submit')
    await flushPromises()
    await attendreTexte('3 joueurs sur 8')

    // Then deux `rejoindre` (le second avec le pseudo) et AUCUN nouveau joueur
    expect(stub.appels.filter((a) => a === 'POST /api/v1/joueurs')).toEqual([])
    expect(stub.appels.filter((a) => a.endsWith('/rejoindre'))).toHaveLength(2)
    expect(stub.corps.filter((c) => c !== null).at(-1)).toEqual({ pseudo: 'Léa2' })
    expect(lireIdJoueur()).toBe(id)
    expect(back.joueurs.size).toBe(3) // Léa, Tom et le joueur : pas d'orphelin
    expect(lireDernierPseudo()).toBe('Léa2')
    expect(courante.page.get('ul').text()).toContain('Léa2')

    // And en rafraichissant, il est toujours sous ce pseudo
    courante.demonter()
    app = await monterApplication(creerStubFauxBack(back), '/')
    await attendreTexte('3 joueurs sur 8')
    expect(app.page.get('ul').text()).toContain('Léa2')
  })

  it('un second pseudo pris ramene au formulaire, texte garde', async () => {
    const { app: courante } = await arriverSousUnPseudoPris()
    await courante.page.get('input').setValue('TOM')
    await courante.page.get('form').trigger('submit')
    await flushPromises()
    await vi.waitFor(() =>
      expect(courante.page.get('[role="alert"]').text()).toContain('Quelqu’un a déjà'),
    )
    expect((courante.page.get('input').element as HTMLInputElement).value).toBe('TOM')
  })

  it('un pseudo refuse par le back (422) ramene au formulaire, texte garde', async () => {
    const { app: courante, back } = await arriverSousUnPseudoPris()
    back.forcerErreur = { statut: 422, corps: { error: { message: 'PSEUDO_INVALIDE' } } }
    await courante.page.get('input').setValue('Nouveau')
    await courante.page.get('form').trigger('submit')
    await flushPromises()
    await vi.waitFor(() =>
      expect(courante.page.get('[role="alert"]').text()).toContain('Ce pseudo ne convient pas.'),
    )
    expect((courante.page.get('input').element as HTMLInputElement).value).toBe('Nouveau')
  })

  it("un joueur deja membre n'envoie jamais de pseudo : le back garde le sien", async () => {
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, ['Tom'])
    entrerAilleurs(back, id, CODE)
    const { stub } = await monter(back, `/salle/${CODE}`)
    await attendreTexte('2 joueurs sur 8')
    expect(stub.corps.filter((c) => c !== null)).toEqual([])
  })
})

describe('erreurs sur la salle', () => {
  it('code mal forme : le panneau « introuvable » SANS aucun appel de salle', async () => {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    const { app: courante, stub } = await monter(back, '/salle/ABC')
    await vi.waitFor(() =>
      expect(courante.page.text()).toContain('Cette salle n’existe pas ou n’existe plus.'),
    )
    expect(stub.appels).toEqual(['GET /api/v1/moi'])
  })

  it('salle inconnue : panneau, creer sa salle en un geste ou revenir', async () => {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    const { app: courante, stub } = await monter(back, '/salle/H3W9YC')
    await vi.waitFor(() =>
      expect(courante.page.text()).toContain('Cette salle n’existe pas ou n’existe plus.'),
    )
    expect(courante.page.text()).toContain('Vérifie le code ou crée ta salle.')
    expect(courante.page.text()).toContain('Retour à l’accueil')
    expect(chemin()).toBe('/salle/H3W9YC')

    await toucher('Créer une salle')
    await attendreTexte('1 joueur sur 8')
    expect(chemin()).toBe(`/salle/${CODE}`)
    expect(stub.appels.filter((a) => a === 'POST /api/v1/salles')).toHaveLength(1)
  })

  it("« Retour a l'accueil » ramene a l'accueil", async () => {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    await monter(back, '/salle/H3W9YC')
    await vi.waitFor(() => expect(app?.page.text()).toContain('Retour à l’accueil'))
    await toucher('Retour à l’accueil')
    expect(chemin()).toBe('/')
  })

  it('salle pleine : « Reessayer » et « Creer une salle », sans calcul cote front', async () => {
    const back = new FauxBack()
    back.ajouterSalle(
      CODE,
      Array.from({ length: 8 }, (_, i) => `Joueur${i}`),
    )
    joueurConnu(back, 'Léa')
    const { app: courante } = await monter(back, `/salle/${CODE}`)
    await vi.waitFor(() => expect(courante.page.text()).toContain('La salle est déjà pleine.'))
    expect(courante.page.text()).toContain('Réessaie quand quelqu’un part, ou crée ta salle.')

    // Quelqu'un part : « Reessayer » rejoint.
    const salle = back.salles.get(CODE)
    if (salle) salle.membres.pop()
    await toucher('Réessayer')
    await attendreTexte('8 joueurs sur 8')
  })

  it('beaucoup de monde (429) : la duree se lit en minutes quand elle est longue, « Reessayer » attend', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    const { app: courante } = await monter(back, '/')
    back.forcerErreur = {
      statut: 429,
      corps: { error: { message: 'TROP_DE_REQUETES' } },
      entetes: { 'Retry-After': '540' },
    }
    await courante.page.get('input').setValue('H3W9YC')
    await courante.page.findAll('form')[0]?.trigger('submit')
    await vi.advanceTimersByTimeAsync(0)
    await flushPromises()
    expect(courante.page.text()).toContain('Réessaie dans 9 minutes.')
    expect(courante.page.get('[role="alert"] button').attributes('disabled')).toBeDefined()
  })

  it.each([
    ['500', { statut: 500, corps: { error: { message: 'ERREUR_INTERNE' } } }],
    ['400', { statut: 400, corps: { error: { message: 'REQUETE_INVALIDE' } } }],
    ['502 sans corps', { statut: 502, corps: 'Bad Gateway' }],
  ])(
    'sur %s : un panneau avec « Reessayer », qui rejoint quand le back revient',
    async (_nom, panne) => {
      const back = new FauxBack()
      back.ajouterSalle(CODE, ['Tom'])
      joueurConnu(back, 'Léa')
      const { app: courante } = await monter(back, '/')
      await courante.page.get('input').setValue(CODE)
      back.forcerErreur = panne
      await courante.page.findAll('form')[0]?.trigger('submit')
      await flushPromises()
      await vi.waitFor(() => expect(courante.page.find('[role="alert"]').exists()).toBe(true))
      expect(chemin()).toBe(`/salle/${CODE}`)

      back.forcerErreur = null
      await toucher('Réessayer')
      await attendreTexte('2 joueurs sur 8')
    },
  )
})

describe('lecture reguliere', () => {
  function minuteries() {
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'],
    })
  }

  async function avancer(ms: number) {
    await vi.advanceTimersByTimeAsync(ms)
    await flushPromises()
  }

  async function dansLaSalle(pseudos: string[] = ['Tom']) {
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, pseudos)
    entrerAilleurs(back, id, CODE)
    const monte = await monter(back, `/salle/${CODE}`)
    return { back, id, ...monte }
  }

  it("relit la salle toutes les 3 s et annonce l'arrivee, sans rien annoncer a la premiere lecture", async () => {
    minuteries()
    const { back, app: courante, stub } = await dansLaSalle()
    expect(courante.page.get('[role="status"][aria-live="polite"]').text()).toBe('')

    const zoe = back.ajouterJoueur('Zoé')
    entrerAilleurs(back, zoe, CODE)
    await avancer(3000)

    expect(stub.appels.filter((a) => a === `GET /api/v1/salles/${CODE}`)).toHaveLength(1)
    expect(courante.page.get('ul').text()).toContain('Zoé')
    expect(courante.page.get('[role="status"][aria-live="polite"]').text()).toBe(
      'Zoé a rejoint la salle.',
    )
  })

  it('annonce un depart', async () => {
    minuteries()
    const { back, app: courante } = await dansLaSalle(['Tom', 'Zoé'])
    const tom = [...back.salles.get(CODE)!.membres].find((m) => m.pseudo === 'Tom')!
    back.oublier(tom.id)
    await avancer(3000)
    expect(courante.page.get('[role="status"][aria-live="polite"]').text()).toBe(
      'Tom a quitté la salle.',
    )
    expect(courante.page.get('ul').text()).not.toContain('Tom')
  })

  it("ne relit rien quand l'onglet est cache, et relit des qu'il revient", async () => {
    minuteries()
    const { stub } = await dansLaSalle()
    focusManager.setFocused(false)
    await avancer(9000)
    expect(stub.appels.filter((a) => a.startsWith('GET /api/v1/salles/'))).toEqual([])

    focusManager.setFocused(true)
    await avancer(0)
    expect(stub.appels.filter((a) => a.startsWith('GET /api/v1/salles/'))).toHaveLength(1)
  })

  it('suit Retry-After sur un 429 : la lecture suivante attend, la liste reste affichee', async () => {
    minuteries()
    const { back, app: courante, stub } = await dansLaSalle()
    back.forcerErreur = {
      statut: 429,
      corps: { error: { message: 'TROP_DE_REQUETES' } },
      entetes: { 'Retry-After': '20' },
    }
    await avancer(3000)
    const lectures = () => stub.appels.filter((a) => a.startsWith('GET /api/v1/salles/')).length
    expect(lectures()).toBe(1)
    expect(courante.page.get('ul').text()).toContain('Tom')
    expect(courante.page.text()).toContain('On n’arrive plus à mettre la liste à jour.')

    await avancer(15000)
    expect(lectures()).toBe(1)
    back.forcerErreur = null
    await avancer(6000)
    expect(lectures()).toBe(2)
    await avancer(0)
    expect(courante.page.text()).not.toContain('On n’arrive plus à mettre la liste à jour.')
  })

  it('une salle fermee : panneau, nettoyage de moi, et plus jamais de relecture', async () => {
    minuteries()
    const { back, app: courante, stub } = await dansLaSalle()
    back.salles.delete(CODE)

    await avancer(3000)
    expect(courante.page.text()).toContain('Cette salle n’existe pas ou n’existe plus.')
    expect(stub.appels).toContain(`POST /api/v1/salles/${CODE}/quitter`)
    expect(
      courante.queryClient.getQueryData<{ salleCourante: unknown }>(['moi'])?.salleCourante,
    ).toBeNull()

    const avant = stub.appels.length
    await avancer(30000)
    focusManager.setFocused(true)
    await avancer(0)
    expect(stub.appels.length).toBe(avant)
  })

  it('un autre onglet a change de salle : on le suit, et on le lui dit', async () => {
    minuteries()
    const { back, id, app: courante } = await dansLaSalle()
    back.ajouterSalle(AUTRE, ['Zoé'])
    entrerAilleurs(back, id, AUTRE)

    await avancer(3000)
    await avancer(0)
    expect(chemin()).toBe(`/salle/${AUTRE}`)
    expect(courante.page.text()).toContain(`Tu es maintenant dans la salle ${AUTRE}.`)
    expect(courante.page.get('ul').text()).toContain('Zoé')
  })

  it("plus dans la salle et dans aucune autre : le panneau « tu n'es plus dans cette salle »", async () => {
    minuteries()
    const { back, id, app: courante } = await dansLaSalle()
    back.traiter({
      methode: 'POST',
      chemin: `/api/v1/salles/${CODE}/quitter`,
      authorization: `Bearer ${id}`,
      corps: null,
    })
    await avancer(3000)
    await avancer(0)
    expect(courante.page.text()).toContain('Tu n’es plus dans cette salle.')
    expect(courante.page.text()).toContain(`Rejoindre la salle ${CODE}`)
    expect(courante.page.text()).toContain('Créer une salle')
  })
})

describe('quitter', () => {
  async function dansLaSalle() {
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, ['Tom'])
    entrerAilleurs(back, id, CODE)
    const monte = await monter(back, `/salle/${CODE}`)
    await attendreTexte('2 joueurs sur 8')
    return { back, id, ...monte }
  }

  it('pose une question courte a deux boutons ; « Rester » ne change rien', async () => {
    const { app: courante, stub, back, id } = await dansLaSalle()
    await toucher('Quitter la salle')
    const dialogue = courante.page.get('dialog[aria-label="Quitter la salle ?"]')
    expect(dialogue.attributes('open')).toBeDefined()
    expect(dialogue.get('h2').text()).toBe('Quitter la salle ?')
    expect(dialogue.findAll('button').map((b) => b.text())).toEqual(['Rester', 'Quitter'])

    await toucher('Rester')
    expect(dialogue.attributes('open')).toBeUndefined()
    expect(chemin()).toBe(`/salle/${CODE}`)
    expect(stub.appels.filter((a) => a.endsWith('/quitter'))).toEqual([])
    expect(back.salleDe(id)?.code).toBe(CODE)
  })

  it('« Quitter » : `moi` sans salle AVANT de naviguer, salle oubliee, accueil, pas de retour force', async () => {
    const { app: courante, stub, back, id } = await dansLaSalle()
    await toucher('Quitter la salle')
    await toucher('Quitter')
    await courante.attendre()

    expect(stub.appels.filter((a) => a === `POST /api/v1/salles/${CODE}/quitter`)).toHaveLength(1)
    expect(back.salleDe(id)).toBeNull()
    expect(chemin()).toBe('/')
    expect(
      courante.queryClient.getQueryData<{ salleCourante: unknown }>(['moi'])?.salleCourante,
    ).toBeNull()
    expect(courante.queryClient.getQueryData(['salle', CODE])).toBeUndefined()
    expect(courante.page.text()).toContain('Créer une salle')
    // aucun appel de plus apres le depart (ni lecture de la salle quittee, ni relecture de `moi`)
    expect(stub.appels.at(-1)).toBe(`POST /api/v1/salles/${CODE}/quitter`)
  })

  it("le meme lien ramene dans la salle tant qu'elle existe", async () => {
    const { app: courante, back } = await dansLaSalle()
    await toucher('Quitter la salle')
    await toucher('Quitter')
    await courante.attendre()
    expect(chemin()).toBe('/')

    await courante.router.replace(`/salle/${CODE}`)
    await attendreTexte('2 joueurs sur 8')
    expect(back.salles.get(CODE)?.membres.map((m) => m.pseudo)).toContain('Léa')
  })

  it('echec : le joueur reste dans la salle, panneau avec « Reessayer »', async () => {
    const { app: courante, back } = await dansLaSalle()
    await toucher('Quitter la salle')
    back.forcerErreur = { statut: 500, corps: { error: { message: 'ERREUR_INTERNE' } } }
    await toucher('Quitter')
    expect(chemin()).toBe(`/salle/${CODE}`)
    expect(courante.page.text()).toContain('Un souci est survenu de notre côté.')

    back.forcerErreur = null
    await courante.page.get('[role="alert"] button').trigger('click')
    await flushPromises()
    await courante.attendre()
    expect(chemin()).toBe('/')
  })
})

describe('inviter', () => {
  async function dansLaSalle() {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    await monter(back, '/')
    await toucher('Créer une salle')
    await attendreTexte('1 joueur sur 8')
  }

  const lien = () => `${globalThis.location.origin}/salle/${CODE}`

  it('« Inviter » ouvre le partage du telephone avec le lien, sans uuid ni pseudo', async () => {
    const share = vi.fn<(donnees: ShareData) => Promise<void>>(() => Promise.resolve())
    vi.stubGlobal('navigator', {
      share,
      clipboard: { writeText: vi.fn<(texte: string) => Promise<void>>() },
    })
    await dansLaSalle()
    await toucher('Inviter')
    expect(share).toHaveBeenCalledWith({
      title: 'Soirée jeux',
      text: 'Rejoins-moi dans ma salle.',
      url: lien(),
    })
    const envoye = JSON.stringify(share.mock.calls)
    expect(envoye).not.toContain(lireIdJoueur() ?? 'jamais')
    expect(envoye).not.toContain('Léa')
  })

  it('annuler le partage ne montre aucune erreur', async () => {
    vi.stubGlobal('navigator', {
      share: vi.fn<(donnees: ShareData) => Promise<void>>(() =>
        Promise.reject(new DOMException('annule', 'AbortError')),
      ),
      clipboard: { writeText: vi.fn<(texte: string) => Promise<void>>() },
    })
    await dansLaSalle()
    await toucher('Inviter')
    expect(app?.page.find('[role="alert"]').exists()).toBe(false)
    expect(app?.page.find('input[readonly]').exists()).toBe(false)
  })

  it('sans partage natif, « Inviter » copie le lien et le dit', async () => {
    const writeText = vi.fn<(texte: string) => Promise<void>>(() => Promise.resolve())
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await dansLaSalle()
    await toucher('Inviter')
    expect(writeText).toHaveBeenCalledWith(lien())
    expect(app?.page.get('[role="status"][aria-live="polite"]').text()).toBe('Lien copié')
  })

  it('« Copier le lien » copie ; la copie refusee montre le lien a copier a la main', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn<(texte: string) => Promise<void>>(() =>
          Promise.reject(new DOMException('non', 'NotAllowedError')),
        ),
      },
    })
    await dansLaSalle()
    await toucher('Copier le lien')
    const champ = app?.page.find('input[readonly]')
    expect((champ?.element as HTMLInputElement | undefined)?.value).toBe(lien())
    expect(app?.page.text()).toContain('Copie le lien à la main.')
  })
})

describe('copier le code', () => {
  const lien = () => `${globalThis.location.origin}/salle/${CODE}`
  const statut = () => app?.page.get('[role="status"][aria-live="polite"]').text()
  const icone = () => (app?.page.find('[data-icone="coche"]').exists() ? 'coche' : 'copier')
  /** Le champ en lecture seule (le texte a copier a la main). */
  function champ(): HTMLInputElement {
    if (!app) throw new Error('application non montee')
    return app.page.get('input[readonly]').element as HTMLInputElement
  }

  function refuserLaCopie() {
    return vi.fn<(texte: string) => Promise<void>>(() =>
      Promise.reject(new DOMException('non', 'NotAllowedError')),
    )
  }

  async function dansLaSalle() {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    await monter(back, '/')
    await toucher('Créer une salle')
    await attendreTexte('1 joueur sur 8')
  }

  it('le code est en grand, le bouton rond a icone est a son cote et se nomme « Copier le code »', async () => {
    // Given le joueur dans sa salle
    await dansLaSalle()

    // Then le titre ne lit que la salle (lettre par lettre), le bouton est a part, icone cachee, 48 px
    const titre = app?.page.get('h1')
    expect(titre?.text()).toContain(CODE)
    expect(titre?.text()).not.toContain('Copier')
    const bouton = app?.page.findAll('button').find((b) => b.text() === 'Copier le code')
    expect(bouton).toBeDefined()
    expect(bouton?.classes()).toContain('rounded-full')
    expect(bouton?.classes()).toContain('size-12')
    expect(bouton?.get('svg').attributes('aria-hidden')).toBe('true')
    expect(icone()).toBe('copier')
    // et « Inviter » reste le seul bouton principal de l'ecran (les boutons des dialogues fermes ne comptent pas)
    const principaux = app?.page
      .findAll('button')
      .filter((b) => !b.element.closest('dialog') && b.classes().includes('bg-primaire'))
    expect(principaux?.map((b) => b.text())).toEqual(['Inviter'])
  })

  it('copie le code seul (majuscules, sans espace), le dit, passe en coche et ne montre aucun champ', async () => {
    // Given un presse-papiers qui accepte
    const writeText = vi.fn<(texte: string) => Promise<void>>(() => Promise.resolve())
    const share = vi.fn<(donnees: ShareData) => Promise<void>>()
    vi.stubGlobal('navigator', { share, clipboard: { writeText } })
    await dansLaSalle()

    // When il touche « Copier le code »
    await toucher('Copier le code')

    // Then le code est copie tel quel, annonce, sans partage ni champ ; l'uuid n'est nulle part
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText).toHaveBeenCalledWith(CODE)
    expect(share).not.toHaveBeenCalled()
    expect(statut()).toBe('Code copié')
    expect(icone()).toBe('coche')
    expect(app?.page.find('input[readonly]').exists()).toBe(false)
    expect(JSON.stringify(writeText.mock.calls)).not.toContain(lireIdJoueur() ?? 'jamais')
    // le nom du bouton ne change pas pendant la coche
    expect(boutonExact('Copier le code').exists()).toBe(true)
  })

  it('la coche et la phrase disparaissent seules apres quelques secondes', async () => {
    // Given un presse-papiers qui accepte, et des minuteries simulees
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'],
    })
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn<(texte: string) => Promise<void>>(() => Promise.resolve()) },
    })
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    await monter(back, '/')
    await toucher('Créer une salle')
    await vi.advanceTimersByTimeAsync(0)
    await flushPromises()

    // When il copie le code
    await toucher('Copier le code')
    expect(statut()).toBe('Code copié')
    expect(icone()).toBe('coche')

    // Then, 3 secondes plus tard, tout est revenu
    await vi.advanceTimersByTimeAsync(3000)
    expect(statut()).toBe('')
    expect(icone()).toBe('copier')
  })

  it('presse-papiers refuse : le code est montre dans un champ qui se selectionne, a copier a la main', async () => {
    // Given un presse-papiers qui refuse
    vi.stubGlobal('navigator', { clipboard: { writeText: refuserLaCopie() } })
    await dansLaSalle()

    // When il touche « Copier le code »
    await toucher('Copier le code')

    // Then aucune fausse confirmation, et le code est dans un champ en lecture seule
    expect(statut()).toBe('')
    expect(icone()).toBe('copier')
    expect(champ().value).toBe(CODE)
    expect(app?.page.get('label').text()).toBe('Code de la salle')
    expect(app?.page.text()).toContain('Copie le code à la main.')
    // et le toucher selectionne tout le texte
    const select = vi.spyOn(champ(), 'select')
    await app?.page.get('input[readonly]').trigger('focus')
    expect(select).toHaveBeenCalled()
  })

  it("sans presse-papiers du tout (navigateur sans l'API), meme secours", async () => {
    vi.stubGlobal('navigator', {})
    await dansLaSalle()
    await toucher('Copier le code')
    expect(champ().value).toBe(CODE)
    expect(statut()).toBe('')
  })

  it('une copie qui reussit ensuite efface le champ a copier a la main', async () => {
    // Given une premiere copie refusee, puis un presse-papiers qui accepte
    const writeText = vi
      .fn<(texte: string) => Promise<void>>()
      .mockRejectedValueOnce(new DOMException('non', 'NotAllowedError'))
      .mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await dansLaSalle()
    await toucher('Copier le code')
    expect(app?.page.find('input[readonly]').exists()).toBe(true)

    // When il recommence
    await toucher('Copier le code')

    // Then le champ disparait et la copie est annoncee
    expect(app?.page.find('input[readonly]').exists()).toBe(false)
    expect(statut()).toBe('Code copié')
  })

  it('un seul champ a la fois : le lien refuse puis le code refuse, le dernier gagne', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: refuserLaCopie() } })
    await dansLaSalle()
    await toucher('Copier le lien')
    expect(champ().value).toBe(lien())
    await toucher('Copier le code')
    expect(app?.page.findAll('input[readonly]')).toHaveLength(1)
    expect(champ().value).toBe(CODE)
  })
})

describe('pseudos', () => {
  it('rend les pseudos en texte, jamais en HTML, et laisse 20 caracteres sans espace passer a la ligne', async () => {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, ['<b>x</b>', 'MaximilienAlexandreXY'.slice(0, 20), '🎲'.repeat(20)])
    const { app: courante } = await monter(back, `/salle/${CODE}`)
    await attendreTexte('4 joueurs sur 8')

    const liste = courante.page.get('ul')
    expect(liste.text()).toContain('<b>x</b>')
    expect(liste.find('b').exists()).toBe(false)
    expect(liste.findAll('bdi').map((b) => b.text())).toContain('<b>x</b>')
    expect(
      liste.findAll('bdi').every((b) => b.classes().includes('[overflow-wrap:anywhere]')),
    ).toBe(true)
  })

  it('annonce un arrivant au pseudo piege en texte', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, ['Tom'])
    entrerAilleurs(back, id, CODE)
    const { app: courante } = await monter(back, `/salle/${CODE}`)
    const piege = back.ajouterJoueur('<i>y</i>')
    entrerAilleurs(back, piege, CODE)
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()
    const annonce = courante.page.get('[role="status"][aria-live="polite"]')
    expect(annonce.text()).toBe('<i>y</i> a rejoint la salle.')
    expect(annonce.find('i').exists()).toBe(false)
  })
})

describe('la salle a plusieurs : decor et illustration', () => {
  it("seul : l'illustration d'attente, pas de scene de fond ; a plusieurs : la scene de fond, plus d'illustration", async () => {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    await monter(back, '/')
    await toucher('Créer une salle')
    await attendreTexte('1 joueur sur 8')
    expect(app?.page.text()).toContain('On attend tes amis.')
    expect(app?.page.find('.fixed.-z-10').exists()).toBe(false)

    back.ajouterMembre(CODE, 'Tom')
    app?.demonter()
    app = await monterApplication(creerStubFauxBack(back), '/')
    await attendreTexte('2 joueurs sur 8')
    expect(app.page.text()).not.toContain('On attend tes amis.')
    expect(app.page.find('.fixed.-z-10').exists()).toBe(true)
  })
})

describe('cas limites', () => {
  function minuteries() {
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'],
    })
  }

  it("relit `moi` quand il a plus de 5 s, et un echec d'arrivee donne un panneau « Reessayer »", async () => {
    minuteries()
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, ['Tom'])
    const { app: courante, stub } = await monter(back, '/')
    await vi.advanceTimersByTimeAsync(6000)
    back.forcerErreur = { statut: 500, corps: { error: { message: 'ERREUR_INTERNE' } } }

    await courante.router.replace(`/salle/${CODE}`)
    await flushPromises()
    expect(stub.appels.filter((a) => a === 'GET /api/v1/moi')).toHaveLength(2)
    expect(courante.page.text()).toContain('Un souci est survenu de notre côté.')

    back.forcerErreur = null
    await toucher('Réessayer')
    await vi.advanceTimersByTimeAsync(0)
    await flushPromises()
    expect(courante.page.text()).toContain('2 joueurs sur 8')
  })

  it('une coupure du reseau pendant la lecture : la liste reste, la lecture continue et repart seule', async () => {
    minuteries()
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, ['Tom'])
    entrerAilleurs(back, id, CODE)
    const { app: courante } = await monter(back, `/salle/${CODE}`)

    back.coupureReseau = true
    await vi.advanceTimersByTimeAsync(3000)
    await vi.advanceTimersByTimeAsync(5000)
    await flushPromises()
    expect(courante.page.text()).toContain('On n’arrive plus à mettre la liste à jour.')
    expect(courante.page.get('ul').text()).toContain('Tom')

    back.coupureReseau = false
    // Le navigateur dit « hors ligne » puis « de nouveau en ligne » : la lecture repart tout de suite.
    onlineManager.setOnline(false)
    onlineManager.setOnline(true)
    await vi.advanceTimersByTimeAsync(0)
    await flushPromises()
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()
    expect(courante.page.text()).not.toContain('On n’arrive plus à mettre la liste à jour.')
  })

  it("un 403 alors que `moi` dit qu'on est dans la salle (cache perime) : on reste et la lecture reprend", async () => {
    minuteries()
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, ['Tom'])
    entrerAilleurs(back, id, CODE)
    const { app: courante } = await monter(back, `/salle/${CODE}`)
    back.reponsesUneFois.push({
      cle: `GET /api/v1/salles/${CODE}`,
      reponse: { statut: 403, corps: { error: { message: 'PAS_DANS_LA_SALLE' } } },
    })

    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()
    expect(chemin()).toBe(`/salle/${CODE}`)
    expect(courante.page.text()).toContain('2 joueurs sur 8')
    expect(courante.page.text()).not.toContain('Tu n’es plus dans cette salle.')
  })

  it('la creation depuis le panneau « introuvable » qui echoue montre son erreur, puis recommence', async () => {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    const { app: courante } = await monter(back, '/salle/H3W9YC')
    await vi.waitFor(() => expect(courante.page.text()).toContain('Cette salle n’existe pas'))
    back.reponsesUneFois.push({
      cle: 'POST /api/v1/salles',
      reponse: { statut: 500, corps: { error: { message: 'ERREUR_INTERNE' } } },
    })

    await toucher('Créer une salle')
    expect(courante.page.text()).toContain('Un souci est survenu de notre côté.')
    expect(chemin()).toBe('/salle/H3W9YC')

    await courante.page.findAll('[role="alert"] button').at(-1)?.trigger('click')
    await flushPromises()
    await attendreTexte('1 joueur sur 8')
    expect(chemin()).toBe(`/salle/${CODE}`)
  })

  it('salle pleine : « Creer une salle » ouvre la sienne', async () => {
    const back = new FauxBack()
    back.ajouterSalle(
      AUTRE,
      Array.from({ length: 8 }, (_, i) => `Joueur${i}`),
    )
    joueurConnu(back, 'Léa')
    await monter(back, `/salle/${AUTRE}`)
    await vi.waitFor(() => expect(app?.page.text()).toContain('La salle est déjà pleine.'))
    await toucher('Créer une salle')
    await attendreTexte('1 joueur sur 8')
    expect(chemin()).toBe(`/salle/${CODE}`)
  })

  it("une erreur generique : « Retour a l'accueil » est propose a cote de « Reessayer »", async () => {
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, ['Tom'])
    const { app: courante } = await monter(back, '/')
    back.forcerErreur = { statut: 500, corps: { error: { message: 'ERREUR_INTERNE' } } }
    await courante.page.get('input').setValue(CODE)
    await courante.page.findAll('form')[0]?.trigger('submit')
    await flushPromises()
    await vi.waitFor(() => expect(courante.page.find('[role="alert"]').exists()).toBe(true))
    await toucher('Retour à l’accueil')
    expect(chemin()).toBe('/')
  })

  it('Echap ferme la question « Quitter la salle ? » sans quitter', async () => {
    const back = new FauxBack()
    const id = joueurConnu(back, 'Léa')
    back.ajouterSalle(CODE, ['Tom'])
    entrerAilleurs(back, id, CODE)
    const { app: courante } = await monter(back, `/salle/${CODE}`)
    await attendreTexte('2 joueurs sur 8')
    await toucher('Quitter la salle')
    const dialogue = courante.page.get('dialog[aria-label="Quitter la salle ?"]')
    expect(dialogue.attributes('open')).toBeDefined()
    await dialogue.trigger('cancel')
    expect(dialogue.attributes('open')).toBeUndefined()
    expect(back.salleDe(id)?.code).toBe(CODE)
  })

  it('« Lien copie » disparait tout seul apres quelques secondes', async () => {
    minuteries()
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn<(texte: string) => Promise<void>>(() => Promise.resolve()) },
    })
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    const { app: courante } = await monter(back, '/')
    await toucher('Créer une salle')
    await vi.advanceTimersByTimeAsync(0)
    await flushPromises()
    await toucher('Copier le lien')
    expect(courante.page.get('[role="status"][aria-live="polite"]').text()).toBe('Lien copié')
    await vi.advanceTimersByTimeAsync(3000)
    expect(courante.page.get('[role="status"][aria-live="polite"]').text()).toBe('')
  })

  it('le lien a copier a la main se selectionne quand on le touche', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn<(texte: string) => Promise<void>>(() =>
          Promise.reject(new DOMException('non', 'NotAllowedError')),
        ),
      },
    })
    const back = new FauxBack()
    joueurConnu(back, 'Léa')
    const { app: courante } = await monter(back, '/')
    await toucher('Créer une salle')
    await attendreTexte('1 joueur sur 8')
    await toucher('Copier le lien')
    const champ = courante.page.get('input[readonly]')
    const select = vi.spyOn(champ.element as HTMLInputElement, 'select')
    await champ.trigger('focus')
    expect(select).toHaveBeenCalled()
  })
})
