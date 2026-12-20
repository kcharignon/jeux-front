import { afterEach, describe, expect, it, vi } from 'vitest'

import { clientApi } from '../../api/instance'
import { FauxBack } from '../../../tests/faux-back'
import { monterApplication, type ApplicationMontee } from '../../../tests/monter-application'
import { creerStubFauxBack } from '../../../tests/stub-api'
import { lireDernierPseudo, lireIdJoueur, CLE_JOUEUR, CLE_PSEUDO } from './stockage'

// Parcours du joueur, de bout en bout cote composants : routeur, stores, cache, garde et session REELS, faux back en memoire.
let app: ApplicationMontee | null = null

afterEach(() => {
  app?.demonter()
  app = null
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function saisirPseudo(courante: ApplicationMontee, texte: string, envoyer = true) {
  await courante.page.get('input').setValue(texte)
  if (envoyer) await courante.page.get('form').trigger('submit')
  await courante.attendre()
}

describe('premier passage', () => {
  it('mene un anonyme au pseudo sans aucun appel, puis cree le joueur et dit bonjour', async () => {
    // Given un navigateur vierge qui ouvre le site
    const back = new FauxBack()
    const stub = creerStubFauxBack(back)
    app = await monterApplication(stub, '/')

    // Then il voit « Choisis ton pseudo » et RIEN n'a ete appele
    expect(app.router.currentRoute.value.path).toBe('/pseudo')
    expect(app.page.get('h1').text()).toBe('Choisis ton pseudo')
    expect(stub.appels).toEqual([])

    // When il tape son pseudo et valide (un seul geste)
    await saisirPseudo(app, '  Léa ')

    // Then un seul POST /joueurs sans Authorization, l'uuid est stocke, il est a l'accueil et lit « Salut Léa »
    expect(stub.appels).toEqual(['POST /api/v1/joueurs'])
    expect(stub.autorisations).toEqual([null])
    expect(lireIdJoueur()).not.toBeNull()
    expect(lireDernierPseudo()).toBe('Léa')
    expect(app.router.currentRoute.value.path).toBe('/')
    expect(app.page.get('h1').text()).toBe('Salut Léa')
  })

  it("n'envoie qu'un POST /joueurs sur un double toucher", async () => {
    const back = new FauxBack()
    const stub = creerStubFauxBack(back)
    app = await monterApplication(stub, '/pseudo')

    await app.page.get('input').setValue('Léa')
    await Promise.all([
      app.page.get('form').trigger('submit'),
      app.page.get('form').trigger('submit'),
    ])
    await app.attendre()

    expect(stub.appels.filter((a) => a === 'POST /api/v1/joueurs')).toHaveLength(1)
  })

  it("garde l'uuid hors du cache des requetes et des mutations", async () => {
    const back = new FauxBack()
    app = await monterApplication(creerStubFauxBack(back), '/')
    await saisirPseudo(app, 'Léa')

    const uuid = lireIdJoueur() ?? ''
    expect(uuid).not.toBe('')
    const cache = JSON.stringify(
      app.queryClient
        .getQueryCache()
        .getAll()
        .map((q) => q.state),
    )
    const mutations = JSON.stringify(
      app.queryClient
        .getMutationCache()
        .getAll()
        .map((m) => m.state),
    )
    expect(cache).not.toContain(uuid)
    expect(mutations).not.toContain(uuid)
    expect(cache).toContain('Léa')
  })

  it("n'affiche et n'ecrit l'uuid nulle part : page, adresse, console", async () => {
    // Given un espion sur toute la console (warn et error sont deja interdits par tests/setup.ts)
    const sorties: string[] = []
    for (const niveau of ['log', 'info', 'debug'] as const) {
      vi.spyOn(console, niveau).mockImplementation(
        (...args: unknown[]) => void sorties.push(args.map(String).join(' ')),
      )
    }
    const back = new FauxBack()
    app = await monterApplication(creerStubFauxBack(back), '/')

    // When le joueur parcourt le site : creation, rechargement
    await saisirPseudo(app, 'Léa')
    const uuid = lireIdJoueur() ?? ''
    app.demonter()
    app = await monterApplication(creerStubFauxBack(back), '/')

    // Then l'uuid n'est ni dans le document, ni dans l'adresse, ni dans la console
    expect(document.body.innerHTML).not.toContain(uuid)
    expect(app.router.currentRoute.value.fullPath).not.toContain(uuid)
    expect(sorties.join('\n')).not.toContain(uuid)
    expect(window.location.href).not.toContain(uuid)
  })
})

describe('rafraichissement', () => {
  it("retrouve le joueur sans rien redemander : un seul appel /moi avec l'uuid", async () => {
    // Given un joueur connu du back dont l'uuid est deja stocke
    const back = new FauxBack()
    const id = back.ajouterJoueur('Léa')
    localStorage.setItem(CLE_JOUEUR, id)
    const stub = creerStubFauxBack(back)

    // When il ouvre (ou rafraichit) le site
    app = await monterApplication(stub, '/')

    // Then un seul GET /moi, avec Authorization, et il lit « Salut Léa » sans jamais voir l'ecran du pseudo
    expect(stub.appels).toEqual(['GET /api/v1/moi'])
    expect(stub.autorisations).toEqual([`Bearer ${id}`])
    expect(app.router.currentRoute.value.path).toBe('/')
    expect(app.page.get('h1').text()).toBe('Salut Léa')
  })

  it("garde le pseudo d'origine meme si le joueur en retape un autre", async () => {
    const back = new FauxBack()
    const id = back.ajouterJoueur('Léa')
    localStorage.setItem(CLE_JOUEUR, id)
    localStorage.setItem(CLE_PSEUDO, 'Autre')
    app = await monterApplication(creerStubFauxBack(back), '/pseudo')

    // Un joueur reconnu ne voit jamais l'ecran du pseudo : il est renvoye a l'accueil, sous son pseudo d'origine
    expect(app.router.currentRoute.value.path).toBe('/')
    expect(app.page.get('h1').text()).toBe('Salut Léa')
  })

  it("ouvre un lien d'invitation sans uuid sur le pseudo, destination gardee", async () => {
    const back = new FauxBack()
    const stub = creerStubFauxBack(back)
    app = await monterApplication(stub, '/salle/K7M2QX', { routeSalleDeTest: true })

    expect(app.router.currentRoute.value.path).toBe('/pseudo')
    expect(app.router.currentRoute.value.query.retour).toBe('/salle/K7M2QX')
    expect(app.page.text()).toContain('Tu es invité dans la salle K7M2QX.')
    expect(app.page.get('button[type="submit"]').text()).toBe('Rejoindre la salle')

    // Quand il a choisi son pseudo, il arrive sur la salle de l'invitation
    await saisirPseudo(app, 'Tom')
    expect(app.router.currentRoute.value.path).toBe('/salle/K7M2QX')
  })
})

describe('fin de session (401)', () => {
  it("efface l'uuid, garde le pseudo, explique et prerempli le champ", async () => {
    // Given un uuid que le back ne reconnait plus (joueur expire) et un dernier pseudo garde
    const back = new FauxBack()
    localStorage.setItem(CLE_JOUEUR, back.creerUuidFactice())
    localStorage.setItem(CLE_PSEUDO, 'Léa')
    const stub = creerStubFauxBack(back)

    // When le joueur ouvre le site
    app = await monterApplication(stub, '/')

    // Then un seul GET /moi, uuid efface, ecran du pseudo avec le texte du code et le pseudo deja ecrit
    expect(stub.appels).toEqual(['GET /api/v1/moi'])
    expect(lireIdJoueur()).toBeNull()
    expect(app.router.currentRoute.value.path).toBe('/pseudo')
    expect(app.page.text()).toContain('On ne te reconnaît plus.')
    expect(app.page.text()).toContain('Tu peux revenir tout de suite.')
    expect((app.page.get('input').element as HTMLInputElement).value).toBe('Léa')

    // And un geste (valider) suffit pour recreer un joueur : jamais de creation silencieuse avant
    await app.page.get('form').trigger('submit')
    await app.attendre()
    expect(stub.appels).toEqual(['GET /api/v1/moi', 'POST /api/v1/joueurs'])
    expect(app.page.get('h1').text()).toBe('Salut Léa')
    expect(app.page.text()).not.toContain('On ne te reconnaît plus.')
  })

  it("garde la destination quand l'uuid n'est plus reconnu", async () => {
    const back = new FauxBack()
    localStorage.setItem(CLE_JOUEUR, back.creerUuidFactice())
    app = await monterApplication(creerStubFauxBack(back), '/salle/K7M2QX', {
      routeSalleDeTest: true,
    })
    expect(app.router.currentRoute.value.path).toBe('/pseudo')
    expect(app.router.currentRoute.value.query.retour).toBe('/salle/K7M2QX')
  })

  it('traite une seule fois plusieurs 401 simultanes', async () => {
    // Given un joueur connu qui voit son uuid refuse (le back l'oublie en cours de visite)
    const back = new FauxBack()
    const id = back.ajouterJoueur('Léa')
    localStorage.setItem(CLE_JOUEUR, id)
    const stub = creerStubFauxBack(back)
    app = await monterApplication(stub, '/')
    const vider = vi.spyOn(app.queryClient, 'clear')
    back.oublier(id)

    // When dix requetes echouent en meme temps
    await Promise.all(Array.from({ length: 10 }, () => clientApi().GET('/api/v1/moi')))
    await app.attendre()

    // Then un seul traitement : caches vides une fois, ecran du pseudo, texte du code
    expect(vider).toHaveBeenCalledTimes(1)
    expect(lireIdJoueur()).toBeNull()
    expect(app.router.currentRoute.value.path).toBe('/pseudo')
    expect(app.page.text()).toContain('On ne te reconnaît plus.')
  })

  it("ne montre pas « on ne te reconnait plus » a quelqu'un qui n'avait pas d'uuid", async () => {
    app = await monterApplication(creerStubFauxBack(new FauxBack()), '/')
    expect(app.page.text()).not.toContain('On ne te reconnaît plus.')
  })
})

describe("erreurs au demarrage : l'uuid est GARDE", () => {
  it.each([
    [
      '429',
      {
        statut: 429,
        corps: { error: { message: 'TROP_DE_REQUETES' } },
        entetes: { 'Retry-After': '7' },
      },
      'Beaucoup de monde arrive en même temps.',
    ],
    [
      '500',
      { statut: 500, corps: { error: { message: 'ERREUR_INTERNE' } } },
      'Un souci est survenu de notre côté.',
    ],
    ['502 sans corps JSON', { statut: 502, corps: 'Bad Gateway' }, 'Ça n’a pas marché.'],
  ])(
    'sur un %s : panneau, uuid conserve, Reessayer retrouve le joueur',
    async (_nom, panne, phrase) => {
      // Given un joueur connu et un back en panne
      const back = new FauxBack()
      const id = back.ajouterJoueur('Léa')
      localStorage.setItem(CLE_JOUEUR, id)
      back.forcerErreur = panne
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
      app = await monterApplication(creerStubFauxBack(back), '/')

      // Then le panneau parle, l'uuid est la
      expect(app.page.text()).toContain(phrase)
      expect(lireIdJoueur()).toBe(id)
      expect(app.page.find('h1').exists()).toBe(false)

      // When le back revient et que le joueur touche « Reessayer » (apres le delai d'un 429)
      back.forcerErreur = null
      await vi.advanceTimersByTimeAsync(8000)
      await app.page.get('button').trigger('click')
      await vi.advanceTimersByTimeAsync(0)
      await app.attendre()

      // Then il est a l'accueil, reconnu
      expect(app.page.get('h1').text()).toBe('Salut Léa')
      expect(lireIdJoueur()).toBe(id)
    },
  )

  it('sur une coupure reseau : texte reseau, uuid conserve, deux nouvelles tentatives seulement', async () => {
    const back = new FauxBack()
    const id = back.ajouterJoueur('Léa')
    localStorage.setItem(CLE_JOUEUR, id)
    const stub = creerStubFauxBack(back)
    const reseauCoupe = vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Failed to fetch')))
    const sansReseau = {
      ...stub,
      client: (await import('../../api/client')).creerClient({ fetch: reseauCoupe }),
    }
    // La session doit aussi brancher son middleware sur ce client : monterApplication le fait.
    app = await monterApplication(sansReseau, '/')

    expect(reseauCoupe).toHaveBeenCalledTimes(3) // 1 essai + 2 nouvelles tentatives
    expect(app.page.text()).toContain('On n’arrive pas à joindre le site.')
    expect(lireIdJoueur()).toBe(id)
  })
})

describe('plusieurs onglets', () => {
  it("suit un autre onglet qui efface l'uuid : caches vides, retour au pseudo", async () => {
    const back = new FauxBack()
    const id = back.ajouterJoueur('Léa')
    localStorage.setItem(CLE_JOUEUR, id)
    app = await monterApplication(creerStubFauxBack(back), '/')
    expect(app.page.get('h1').text()).toBe('Salut Léa')

    // When un autre onglet efface l'uuid
    localStorage.removeItem(CLE_JOUEUR)
    window.dispatchEvent(
      new StorageEvent('storage', { key: CLE_JOUEUR, oldValue: id, newValue: null }),
    )
    await app.attendre()

    // Then cet onglet vide son cache et demande le pseudo
    expect(app.session.statut).toBe('anonyme')
    // plus aucune donnee de l'ancien joueur en cache (une requete vide peut subsister, sans donnee)
    expect(
      app.queryClient
        .getQueryCache()
        .getAll()
        .every((q) => q.state.data === undefined),
    ).toBe(true)
    expect(app.router.currentRoute.value.path).toBe('/pseudo')
  })

  it('suit un autre onglet qui cree le joueur : ce onglet adopte le meme joueur', async () => {
    const back = new FauxBack()
    app = await monterApplication(creerStubFauxBack(back), '/')
    expect(app.router.currentRoute.value.path).toBe('/pseudo')

    // When un autre onglet cree le joueur « Léa »
    const id = back.ajouterJoueur('Léa')
    localStorage.setItem(CLE_JOUEUR, id)
    window.dispatchEvent(
      new StorageEvent('storage', { key: CLE_JOUEUR, oldValue: null, newValue: id }),
    )
    await app.attendre()

    // Then ce onglet quitte l'ecran du pseudo et montre le meme joueur
    expect(app.router.currentRoute.value.path).toBe('/')
    expect(app.page.get('h1').text()).toBe('Salut Léa')
  })

  it("remplace tout ce qu'il savait quand un autre onglet change de joueur", async () => {
    const back = new FauxBack()
    const idLea = back.ajouterJoueur('Léa')
    const idTom = back.ajouterJoueur('Tom')
    localStorage.setItem(CLE_JOUEUR, idLea)
    app = await monterApplication(creerStubFauxBack(back), '/')

    localStorage.setItem(CLE_JOUEUR, idTom)
    window.dispatchEvent(
      new StorageEvent('storage', { key: CLE_JOUEUR, oldValue: idLea, newValue: idTom }),
    )
    await app.attendre()

    expect(app.page.get('h1').text()).toBe('Salut Tom')
  })

  it("ignore l'evenement d'une autre cle", async () => {
    const back = new FauxBack()
    localStorage.setItem(CLE_JOUEUR, back.ajouterJoueur('Léa'))
    const stub = creerStubFauxBack(back)
    app = await monterApplication(stub, '/')
    const avant = stub.appels.length

    window.dispatchEvent(
      new StorageEvent('storage', { key: 'autre', oldValue: null, newValue: 'x' }),
    )
    await app.attendre()

    expect(stub.appels).toHaveLength(avant)
  })

  it("adopte l'uuid gagnant quand un autre onglet cree son joueur pendant notre POST", async () => {
    // Given deux onglets qui creent un joueur presque en meme temps
    const back = new FauxBack()
    const stub = creerStubFauxBack(back)
    app = await monterApplication(stub, '/pseudo')
    const gagnant = back.ajouterJoueur('Tom')

    // When l'autre onglet ecrit son uuid pendant que notre POST est en vol
    await app.page.get('input').setValue('Léa')
    const envoi = app.page.get('form').trigger('submit')
    localStorage.setItem(CLE_JOUEUR, gagnant)
    await envoi
    await app.attendre()

    // Then l'uuid gagnant n'est pas ecrase et cet onglet montre le joueur retenu
    expect(lireIdJoueur()).toBe(gagnant)
    expect(app.page.get('h1').text()).toBe('Salut Tom')
  })
})

describe('le pseudo', () => {
  it('refuse en local un pseudo trop court, sans appel, et garde le texte tape', async () => {
    const stub = creerStubFauxBack(new FauxBack())
    app = await monterApplication(stub, '/pseudo')

    await saisirPseudo(app, 'L')

    expect(stub.appels).toEqual([])
    expect(app.page.text()).toContain('Ce pseudo ne convient pas.')
    expect(app.page.text()).toContain('Choisis un pseudo de 2 à 20 caractères.')
    expect((app.page.get('input').element as HTMLInputElement).value).toBe('L')
    expect(app.page.get('input').attributes('aria-invalid')).toBe('true')
  })

  it('compte les emojis en points de code : 20 emojis passent, 21 non', async () => {
    const back = new FauxBack()
    const stub = creerStubFauxBack(back)
    app = await monterApplication(stub, '/pseudo')

    await saisirPseudo(app, '😀'.repeat(21))
    expect(stub.appels).toEqual([])

    await saisirPseudo(app, '😀'.repeat(20))
    expect(stub.appels).toEqual(['POST /api/v1/joueurs'])
  })

  it('montre sous le champ le refus du back (PSEUDO_INVALIDE) et garde le texte', async () => {
    const back = new FauxBack()
    back.forcerErreur = { statut: 422, corps: { error: { message: 'PSEUDO_INVALIDE' } } }
    app = await monterApplication(creerStubFauxBack(back), '/pseudo')

    await saisirPseudo(app, 'Léa')

    expect(app.page.text()).toContain('Rien n’a été enregistré.')
    expect((app.page.get('input').element as HTMLInputElement).value).toBe('Léa')
    expect(lireIdJoueur()).toBeNull()
  })

  it.each([
    [400, 'REQUETE_INVALIDE', 'Ça n’a pas marché.'],
    [500, 'ERREUR_INTERNE', 'Un souci est survenu de notre côté.'],
  ] as const)(
    'montre un panneau avec Reessayer sur %s %s, champ rempli',
    async (statut, code, phrase) => {
      const back = new FauxBack()
      back.forcerErreur = { statut, corps: { error: { message: code } } }
      const stub = creerStubFauxBack(back)
      app = await monterApplication(stub, '/pseudo')

      await saisirPseudo(app, 'Léa')
      expect(app.page.text()).toContain(phrase)
      expect((app.page.get('input').element as HTMLInputElement).value).toBe('Léa')

      // Reessayer renvoie le meme pseudo
      back.forcerErreur = null
      await app.page.get('[role="alert"] button').trigger('click')
      await app.attendre()
      expect(stub.appels.filter((a) => a === 'POST /api/v1/joueurs')).toHaveLength(2)
      expect(app.page.get('h1').text()).toBe('Salut Léa')
    },
  )

  it("sur 429, dit combien attendre et ne reactive « Reessayer » qu'apres le delai", async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    const back = new FauxBack()
    back.forcerErreur = {
      statut: 429,
      corps: { error: { message: 'TROP_DE_REQUETES' } },
      entetes: { 'Retry-After': '7' },
    }
    app = await monterApplication(creerStubFauxBack(back), '/pseudo')

    await saisirPseudo(app, 'Léa')
    expect(app.page.text()).toContain('Réessaie dans 7 secondes.')
    const reessayer = () => app!.page.get('[role="alert"] button')
    expect(reessayer().attributes('disabled')).toBeDefined()

    await vi.advanceTimersByTimeAsync(7000)
    expect(reessayer().attributes('disabled')).toBeUndefined()
  })

  it.each(['<b>x</b>', '<i onclick=1>x</i>', '"><u>x'])(
    'affiche le pseudo %s en texte, jamais en HTML',
    async (piege) => {
      // Given un faux back qui rend les pseudos tels quels
      const back = new FauxBack()
      app = await monterApplication(creerStubFauxBack(back), '/pseudo')

      // When le joueur choisit un pseudo piege
      await saisirPseudo(app, piege)
      await app.attendre()

      // Then il se lit tel quel, sans aucun noeud cree
      expect(app.page.get('h1').text()).toBe(`Salut ${piege}`)
      expect(app.page.get('h1 bdi').text()).toBe(piege)
      expect(app.page.find('h1 b, h1 i, h1 u').exists()).toBe(false)
      expect(app.page.find('h1 bdi').element.children).toHaveLength(0)
    },
  )

  it("met le pseudo dans un bdi (un pseudo ne doit pas retourner l'affichage de son voisin)", async () => {
    const back = new FauxBack()
    localStorage.setItem(CLE_JOUEUR, back.ajouterJoueur('Léa'))
    app = await monterApplication(creerStubFauxBack(back), '/')
    expect(app.page.find('h1 bdi').exists()).toBe(true)
  })
})
