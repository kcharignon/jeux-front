import { focusManager, onlineManager } from '@tanstack/vue-query'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { trait } from '../../../tests/dessin'
import { FauxBack } from '../../../tests/faux-back'
import { PROPOSITIONS } from '../../../tests/faux-jeu'
import { FauxTempsReel } from '../../../tests/faux-temps-reel'
import { FauxReseau } from '../../../tests/faux-websocket'
import { monterApplication, type ApplicationMontee } from '../../../tests/monter-application'
import { creerStubFauxBack, type StubApi } from '../../../tests/stub-api'
import ZoneDessin from '../../composants/ZoneDessin.vue'
import { messageDeSalle } from '../salle/message'
import { CLE_JOUEUR } from '../session/stockage'
import { fabriqueNavigateur } from './instance'
import { DELAI_BANDEAU_MS, useSalleDirecteStore } from './salleDirecte'

// « Dessine des mots » de bout en bout cote composants : routeur, stores, cache, garde et session REELS, faux back REST, faux
// serveur temps reel (avec son faux moteur de jeu) et faux WebSocket en memoire. Lea est a l'ecran ; Tom et Eva sont d'autres
// telephones qu'on ne montre pas (`serveur.jouer`). On regarde ce que Lea voit, ce qu'elle envoie et ce qu'elle recoit.

const CODE = 'K7M2QX'
const PARTIES = `/api/v1/salles/${CODE}/parties`
const MOT = 'jet-ski'

interface Banc {
  back: FauxBack
  serveur: FauxTempsReel
  reseau: FauxReseau
  stub: StubApi
  app: ApplicationMontee
  lea: string
  tom: string
  eva: string
}

let banc: Banc | null = null

afterEach(() => {
  banc?.app.demonter()
  banc?.serveur.arreter()
  banc = null
  focusManager.setFocused(undefined)
  onlineManager.setOnline(true)
  messageDeSalle.value = null
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function avancer(ms: number) {
  await vi.advanceTimersByTimeAsync(ms)
  await flushPromises()
}

const rest = (b: Banc, uuid: string, methode: string, chemin: string, corps: unknown = null) =>
  b.back.traiter({ methode, chemin, authorization: `Bearer ${uuid}`, corps })

/**
 * Tom (premier arrive : il est l'hote et dessine en premier), Lea (a l'ecran) et Eva sont dans la salle ; Tom a lance la partie.
 * `ordre` : l'ordre d'arrivee (donc de dessin) ; « lea-apres » : Lea arrive quand la partie est deja lancee, elle regarde.
 */
async function partieLancee(
  options: { ordre?: 'tom-lea-eva' | 'lea-tom-eva' | 'lea-apres'; lancer?: boolean } = {},
): Promise<Banc> {
  vi.useFakeTimers({
    toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'],
  })
  vi.setSystemTime(1_800_000_000_000)
  const back = new FauxBack()
  const lea = back.ajouterJoueur('Léa')
  localStorage.setItem(CLE_JOUEUR, lea)
  const ordre = options.ordre ?? 'tom-lea-eva'
  back.ajouterSalle(
    CODE,
    ordre === 'tom-lea-eva' ? ['Tom'] : ordre === 'lea-apres' ? ['Tom', 'Eva'] : [],
  )
  const rejoindre = (uuid: string) =>
    back.traiter({
      methode: 'POST',
      chemin: `/api/v1/salles/${CODE}/rejoindre`,
      authorization: `Bearer ${uuid}`,
      corps: null,
    })
  let tom = ''
  let eva = ''
  const serveur = new FauxTempsReel(back)
  if (ordre === 'lea-apres') {
    // La partie est lancee par Tom avant que Lea arrive : Lea n'en est pas, elle regarde
    ;[tom, eva] = back.salles.get(CODE)!.membres.map((m) => m.id) as [string, string]
    back.traiter({
      methode: 'POST',
      chemin: PARTIES,
      authorization: `Bearer ${tom}`,
      corps: { jeu: 'dessine-des-mots' },
    })
    rejoindre(lea)
  } else if (ordre === 'tom-lea-eva') {
    tom = back.salles.get(CODE)!.membres[0]!.id
    rejoindre(lea)
    eva = back.ajouterMembre(CODE, 'Eva')
  } else {
    rejoindre(lea)
    tom = back.ajouterMembre(CODE, 'Tom')
    eva = back.ajouterMembre(CODE, 'Eva')
  }
  const reseau = new FauxReseau(serveur)
  const stub = creerStubFauxBack(back)
  const app = await monterApplication(stub, `/salle/${CODE}`, {
    ...fabriqueNavigateur(),
    url: 'ws://test/ws',
    creerSocket: reseau.creerSocket,
    hasard: () => 0.5,
  })
  banc = { back, serveur, reseau, stub, app, lea, tom, eva }
  await avancer(0)
  if (options.lancer !== false) {
    if (ordre !== 'lea-apres') lancer(banc, ordre === 'tom-lea-eva' ? tom : lea)
    await attendreLeJeu(banc)
  }
  return banc
}

/** Un joueur (l'hote) lance la partie. */
function lancer(b: Banc, hote: string) {
  const reponse = rest(b, hote, 'POST', PARTIES, { jeu: 'dessine-des-mots' })
  if (reponse.statut !== 201) throw new Error(`lancement refuse : ${reponse.statut}`)
}

/** L'ecran de jeu est la : la page a suivi la partie lancee. */
async function attendreLeJeu(b: Banc) {
  await avancer(0)
  await vi.waitFor(() => expect(chemin(b)).toBe(`/salle/${CODE}/jeu`))
  await avancer(0)
}

const chemin = (b: Banc) => b.app.router.currentRoute.value.path
const titre = (b: Banc) => b.app.page.get('h1').text()
const bouton = (b: Banc, texte: string) =>
  b.app.page.findAll('button').find((x) => x.text() === texte)
const partieId = (b: Banc) => b.back.salles.get(CODE)!.partie!.id
const partie = (b: Banc) => b.serveur.parties.get(partieId(b))!
const jouer = (
  b: Banc,
  joueur: string,
  type: 'choisir_mot' | 'deviner' | 'dessiner',
  donnees: object,
) => b.serveur.jouer(joueur, partieId(b), type, donnees)
/** Les messages de partie que le client a envoyes, par type. */
const envoyes = (b: Banc, type: string) => b.serveur.recus.filter((m) => m.type === type)
const actionsEnvoyees = (b: Banc, type: string) =>
  envoyes(b, 'game.action').filter((m) => m.message.payload.type === type)

/** Tom choisit son mot : la phase de dessin commence pour tout le monde. */
async function tomChoisit(b: Banc, mot = MOT) {
  expect(jouer(b, b.tom, 'choisir_mot', { mot })).toBeNull()
  await avancer(0)
}

describe('« Dessine des mots » : la partie en direct', () => {
  it('lancee, la partie se suit des l’ecran de jeu : un game.join, la vue et le titre du moment', async () => {
    const b = await partieLancee()
    expect(titre(b)).toBe('Tom choisit un mot…')
    expect(envoyes(b, 'game.join')).toHaveLength(1)
    expect(envoyes(b, 'game.join')[0]!.message.payload).toEqual({ partieId: partieId(b) })
    expect(useSalleDirecteStore().partie?.statut).toBe('suivie')
    // Pas de mot a toucher pour moi, qui ne dessine pas
    expect(b.app.page.findAll('button').map((x) => x.text())).toEqual(['Retour à la salle'])
  })

  it('le dessinateur choisit, puis les devineurs voient le dessin se faire et proposent', async () => {
    const b = await partieLancee()
    await tomChoisit(b)
    expect(titre(b)).toBe('Trouve le mot.')
    expect(b.app.page.text()).toContain('Le mot a 6 lettres.')
    expect(b.app.page.get('.tracking-widest').text()).toBe('_ _ _ - _ _ _')
    expect(b.app.page.findComponent(ZoneDessin).props('actions')).toHaveLength(0)

    // Tom dessine : Lea le voit en direct, sans rien demander
    expect(jouer(b, b.tom, 'dessiner', trait([[10, 10]], { id: 1, fin: false }))).toBeNull()
    expect(jouer(b, b.tom, 'dessiner', trait([[20, 20]], { id: 1, fin: true }))).toBeNull()
    await avancer(0)
    expect(b.app.page.findComponent(ZoneDessin).props('actions')).toHaveLength(2)

    // Lea propose faux, puis juste (sans casse, sans accents, sans trait d'union)
    await b.app.page.get('input').setValue('bateau')
    await b.app.page.get('form').trigger('submit')
    await avancer(0)
    expect(b.app.page.get('[aria-label="Tes propositions"]').text()).toBe('bateauPas ça')
    expect(actionsEnvoyees(b, 'deviner')[0]!.message.payload).toEqual({
      partieId: partieId(b),
      type: 'deviner',
      donnees: { texte: 'bateau' },
    })
    await b.app.page.get('input').setValue('JET SKI')
    await b.app.page.get('form').trigger('submit')
    await avancer(0)
    expect(b.app.page.find('input').exists()).toBe(false)
    expect(b.app.page.text()).toContain('Tu as trouvé le mot. Attends les autres.')
    expect(b.app.page.get('[aria-label="Tes propositions"]').text()).toBe(
      'bateauPas çaJET SKITrouvé',
    )
    // Et la pastille le dit
    expect(b.app.page.get('[aria-label="Joueurs de la partie"]').text()).toContain(
      'Léa(toi) a trouvé',
    )
    // L'annonce du lecteur d'ecran : « Bravo », pas deux fois
    expect(b.app.page.get('.sr-only[aria-live="polite"]').text()).toBe(
      'Pas ça.Bravo, tu as trouvé.',
    )
  })

  it('« Eva a trouvé. » est annonce, sans le mot', async () => {
    const b = await partieLancee()
    await tomChoisit(b)
    expect(jouer(b, b.eva, 'deviner', { texte: 'jetski' })).toBeNull()
    await avancer(0)
    expect(b.app.page.get('.sr-only[aria-live="polite"]').text()).toBe('Eva a trouvé.')
    expect(b.app.page.get('[aria-label="Joueurs de la partie"]').text()).toContain('Eva a trouvé')
    expect(b.app.page.text().toLowerCase()).not.toContain(MOT)
  })

  it('la revelation dit le mot et les points, puis les dessins se suivent jusqu’au classement', async () => {
    const b = await partieLancee()
    await tomChoisit(b)
    jouer(b, b.eva, 'deviner', { texte: MOT })
    b.serveur.avancerPartie(partieId(b))
    await avancer(0)
    expect(titre(b)).toBe(`C’était : ${MOT}`)
    const points = b.app.page
      .findAll('[aria-label="Points de ce dessin"] li')
      .map((li) => li.text())
    expect(points[0]).toMatch(/^Eva\+\d+\d+ points$/)
    expect(b.app.page.text()).toContain('Le prochain dessin arrive.')

    // Dessin suivant : c'est a Lea de dessiner ; la feuille est vierge
    b.serveur.avancerPartie(partieId(b))
    await avancer(0)
    expect(titre(b)).toBe('Choisis un mot à dessiner.')
    expect(b.app.page.get('header').text()).toContain('Dessin 2 sur 3')
    expect(
      b.app.page
        .findAll('main button')
        .map((x) => x.text())
        .slice(1),
    ).toEqual([...PROPOSITIONS[1]!])
    // Lea choisit : un game.action choisir_mot, puis la phase de dessin
    await bouton(b, PROPOSITIONS[1]![1])!.trigger('click')
    await avancer(0)
    expect(actionsEnvoyees(b, 'choisir_mot')[0]!.message.payload.donnees).toEqual({
      mot: PROPOSITIONS[1]![1],
    })
    expect(titre(b)).toBe(`Dessine : ${PROPOSITIONS[1]![1]}`)

    // Jusqu'au bout : dessin, revelation, dessin 3, revelation, fin
    for (let i = 0; i < 2; i++) b.serveur.avancerPartie(partieId(b))
    await avancer(0)
    expect(titre(b)).toBe('Eva choisit un mot…')
    for (let i = 0; i < 3; i++) b.serveur.avancerPartie(partieId(b))
    await avancer(0)
    expect(titre(b)).toBe('La partie est finie.')
    expect(b.app.page.findAll('[aria-label="Classement"] li')).toHaveLength(3)
    // La salle n'est pas encore libre : seulement le retour
    expect(b.app.page.findAll('main button').map((x) => x.text())).toEqual(['Retour à la salle'])
    // Elle l'est : l'hote (Tom) peut relancer, pas Lea
    b.serveur.terminerPartie(partieId(b))
    await avancer(0)
    expect(titre(b)).toBe('La partie est finie.')
    expect(b.app.page.text()).toContain('L’hôte peut relancer une partie.')
    expect(b.app.page.findAll('[aria-label="Classement"] li')).toHaveLength(3)
    expect(bouton(b, 'Rejouer')).toBeUndefined()
  })

  it('le temps est celui du serveur : un telephone en avance ou en retard voit le meme compte a rebours', async () => {
    const b = await partieLancee({ lancer: false })
    // Le serveur a 10 minutes d'avance sur ce telephone
    b.serveur.decalageHorlogeMs = 600_000
    lancer(b, b.tom)
    await attendreLeJeu(b)
    const temps = () => b.app.page.get('[role="timer"]').text().replace(/\s+/g, ' ')
    expect(temps()).toBe('Temps restant : 15 s')
    await avancer(5_000)
    expect(temps()).toBe('Temps restant : 10 s')
    // A zero : 0, et on ATTEND le serveur ; la phase ne change pas toute seule
    await avancer(30_000)
    expect(temps()).toBe('Temps restant : 0 s')
    expect(titre(b)).toBe('Tom choisit un mot…')
    // Le serveur change de phase : le compte repart de son echeance
    b.serveur.avancerPartie(partieId(b))
    await avancer(0)
    expect(titre(b)).toBe('Trouve le mot.')
    expect(temps()).toBe('Temps restant : 30 s')
  })
})

describe('« Dessine des mots » : le mot reste secret', () => {
  /** Tout ce qu'un joueur a recu, en texte (messages WebSocket de la partie). */
  const recuPar = (b: Banc, uuid: string) => JSON.stringify(b.serveur.recuPar.get(uuid) ?? [])
  const normal = (texte: string) => texte.toLowerCase().replace(/[-\s]/g, '')

  it('un devineur ne recoit le mot ni dans ses messages ni dans son ecran avant la revelation', async () => {
    const b = await partieLancee()
    await tomChoisit(b)
    jouer(b, b.tom, 'dessiner', trait([[10, 10]], { id: 1 }))
    jouer(b, b.eva, 'deviner', { texte: 'bateau' })
    await avancer(0)
    jouer(b, b.eva, 'deviner', { texte: MOT })
    await b.app.page.get('input').setValue('bateau')
    await b.app.page.get('form').trigger('submit')
    await avancer(0)
    // Pendant le dessin : ni dans ce que Lea a recu, ni dans ce qu'elle voit
    expect(normal(recuPar(b, b.lea))).not.toContain(normal(MOT))
    expect(normal(b.app.page.html())).not.toContain(normal(MOT))
    // Et ce que le client a envoye non plus (il ne connait pas le mot)
    expect(normal(JSON.stringify(b.serveur.recus))).not.toContain(normal(MOT))

    // A la revelation, il est pour tous
    b.serveur.avancerPartie(partieId(b))
    await avancer(0)
    expect(normal(recuPar(b, b.lea))).toContain(normal(MOT))
    expect(b.app.page.text()).toContain(MOT)
  })

  it('pendant le choix, les trois mots ne vont qu’au dessinateur', async () => {
    const b = await partieLancee()
    const tous = JSON.stringify(b.serveur.recuPar.get(b.lea) ?? [])
    for (const mot of PROPOSITIONS[0]!) expect(tous).not.toContain(mot)
    for (const mot of PROPOSITIONS[0]!) expect(b.app.page.html()).not.toContain(mot)
  })

  it('un spectateur ne recoit pas le mot non plus', async () => {
    const b = await partieLancee({ ordre: 'lea-apres' })
    expect(jouer(b, b.tom, 'choisir_mot', { mot: MOT })).toBeNull()
    await avancer(0)
    expect(titre(b)).toBe('Tu regardes la partie.')
    expect(b.app.page.find('input').exists()).toBe(false)
    expect(normal(recuPar(b, b.lea))).not.toContain(normal(MOT))
    expect(normal(b.app.page.html())).not.toContain(normal(MOT))
    b.serveur.avancerPartie(partieId(b))
    await avancer(0)
    expect(titre(b)).toBe(`C’était : ${MOT}`)
  })
})

describe('« Dessine des mots » : sans salle suivie', () => {
  it('le store ne fait rien tant qu’aucune salle n’est suivie : pas de partie, aucun envoi', () => {
    setActivePinia(createPinia())
    const direct = useSalleDirecteStore()
    direct.suivrePartie('018f0000-0000-7000-8000-000000000009')
    direct.quitterPartie()
    direct.figerPartie()
    direct.dessiner({ op: 'annuler' })
    expect(direct.choisirMot('jet-ski')).toBe(false)
    expect(direct.deviner('bateau')).toBe(false)
    expect(direct.partie).toBeNull()
  })
})

describe('« Dessine des mots » : le dessinateur', () => {
  it('Lea dessine : ses morceaux partent au plus 10 fois par seconde et sont dans le dessin des autres', async () => {
    const b = await partieLancee({ ordre: 'lea-tom-eva' })
    expect(titre(b)).toBe('Choisis un mot à dessiner.')
    await bouton(b, MOT)!.trigger('click')
    await avancer(0)
    expect(titre(b)).toBe(`Dessine : ${MOT}`)
    expect(b.app.page.find('input').exists()).toBe(false)

    const zone = b.app.page.getComponent(ZoneDessin)
    for (let i = 1; i <= 5; i++) zone.vm.$emit('action', trait([[i * 10, 10]], { id: i }))
    await avancer(0)
    // Le trait suit le doigt : tout est deja a l'ecran, mais un seul morceau est parti
    expect(zone.props('actions')).toHaveLength(5)
    expect(actionsEnvoyees(b, 'dessiner')).toHaveLength(1)
    await avancer(1000)
    expect(actionsEnvoyees(b, 'dessiner')).toHaveLength(5)
    expect(partie(b).actions).toHaveLength(5)
    // Un par morceau, dans l'ordre, avec des intentions distinctes
    const ids = actionsEnvoyees(b, 'dessiner').map(
      (m) => (m.message.payload.donnees as { id: number }).id,
    )
    expect(ids).toEqual([1, 2, 3, 4, 5])
    expect(new Set(actionsEnvoyees(b, 'dessiner').map((m) => m.message.id)).size).toBe(5)
    // Le serveur renvoie les morceaux (meme index) : rien n'est dessine deux fois
    expect(useSalleDirecteStore().partie?.actions).toHaveLength(5)
  })

  it('un dessin refuse par le serveur est dit en une phrase, et la feuille repart du serveur', async () => {
    const b = await partieLancee({ ordre: 'lea-tom-eva' })
    await bouton(b, MOT)!.trigger('click')
    await avancer(0)
    // Le serveur passe a la revelation sans que Lea le sache (ligne lente) : son trait sera refuse
    partie(b).avancer()
    b.app.page.getComponent(ZoneDessin).vm.$emit('action', trait([[10, 10]], { id: 1 }))
    await avancer(0)
    expect(useSalleDirecteStore().partie?.refus?.code).toBe('ACTION_ILLEGALE')
    // Le client repart de la vue du serveur : la phase d'apres, et une feuille vide
    expect(envoyes(b, 'game.join')).toHaveLength(2)
    expect(titre(b)).toBe(`C’était : ${MOT}`)
    expect(useSalleDirecteStore().partie?.actions).toEqual([])
  })

  it('deviner quand on dessine : « Tu ne peux pas deviner maintenant. »', async () => {
    const b = await partieLancee({ ordre: 'lea-tom-eva' })
    await bouton(b, MOT)!.trigger('click')
    await avancer(0)
    expect(useSalleDirecteStore().deviner('jet-ski')).toBe(true)
    await avancer(0)
    expect(b.app.page.text()).toContain('Tu ne peux pas deviner maintenant.')
  })
})

describe('« Dessine des mots » : la reprise', () => {
  it('apres une coupure, l’ecran se remet seul : le dessin fait pendant l’absence, les points, le temps', async () => {
    const b = await partieLancee()
    await tomChoisit(b)
    jouer(b, b.tom, 'dessiner', trait([[10, 10]], { id: 1 }))
    await avancer(0)
    expect(b.app.page.findComponent(ZoneDessin).props('actions')).toHaveLength(1)

    b.reseau.injoignable = true
    b.serveur.couperToutes()
    await avancer(DELAI_BANDEAU_MS)
    expect(b.app.page.text()).toContain('On te reconnecte…')
    // Pendant l'absence : Tom dessine, Eva trouve
    jouer(b, b.tom, 'dessiner', trait([[20, 20]], { id: 1 }))
    jouer(b, b.tom, 'dessiner', trait([[30, 30]], { id: 2 }))
    jouer(b, b.eva, 'deviner', { texte: MOT })
    // L'ecran garde ce qu'il savait, la proposition est coupee (pas d'envoi dans le vide)
    expect(titre(b)).toBe('Trouve le mot.')

    b.reseau.injoignable = false
    await avancer(10_000)
    expect(b.app.page.text()).not.toContain('On te reconnecte')
    expect(b.app.page.findComponent(ZoneDessin).props('actions')).toHaveLength(3)
    expect(b.app.page.get('[aria-label="Joueurs de la partie"]').text()).toContain('Eva a trouvé')
    // Une seule reprise de la partie par reconnexion
    expect(envoyes(b, 'game.join')).toHaveLength(2)
    expect(titre(b)).toBe('Trouve le mot.')
    expect(chemin(b)).toBe(`/salle/${CODE}/jeu`)
  })

  it('la phase a change pendant l’absence : la vue entiere remplace tout', async () => {
    const b = await partieLancee()
    await tomChoisit(b)
    b.reseau.injoignable = true
    b.serveur.couperToutes()
    await avancer(100)
    b.serveur.avancerPartie(partieId(b))
    b.reseau.injoignable = false
    await avancer(10_000)
    expect(titre(b)).toBe(`C’était : ${MOT}`)
  })

  it('le dessin reste le meme apres une reprise qui rend le meme dessin (pas de feuille neuve)', async () => {
    const b = await partieLancee()
    await tomChoisit(b)
    jouer(b, b.tom, 'dessiner', trait([[10, 10]], { id: 1 }))
    await avancer(0)
    const feuille = useSalleDirecteStore().partie?.feuille
    b.serveur.couperToutes()
    await avancer(2100)
    expect(useSalleDirecteStore().partie?.feuille).toBe(feuille)
  })

  it('un trou dans le dessin refait game.join et le dessin se recompose', async () => {
    const b = await partieLancee()
    await tomChoisit(b)
    jouer(b, b.tom, 'dessiner', trait([[10, 10]], { id: 1 }))
    await avancer(0)
    // Un morceau se perd en route : le serveur en a deux de plus, le client n'en a vu qu'un
    const connexion = b.reseau.sockets[0]!.connexion
    partie(b).actions.push(trait([[20, 20]], { id: 2 }), trait([[30, 30]], { id: 3 }))
    partie(b).seq += 2
    connexion.envoyer(
      JSON.stringify({
        v: 1,
        type: 'game.event',
        seq: partie(b).seq,
        payload: {
          partieId: partieId(b),
          nom: 'dessin.action',
          donnees: { index: 2, action: trait([[30, 30]], { id: 3 }) },
        },
      }),
    )
    await avancer(0)
    expect(envoyes(b, 'game.join')).toHaveLength(2)
    expect(b.app.page.findComponent(ZoneDessin).props('actions')).toHaveLength(3)
  })

  it('retourner a la salle dit game.leave, y revenir reprend la partie ; la connexion reste la meme', async () => {
    const b = await partieLancee()
    await tomChoisit(b)
    jouer(b, b.tom, 'dessiner', trait([[10, 10]], { id: 1 }))
    await avancer(0)
    await b.app.page.get('header button').trigger('click')
    await avancer(0)
    expect(chemin(b)).toBe(`/salle/${CODE}`)
    expect(envoyes(b, 'game.leave')).toHaveLength(1)
    expect(useSalleDirecteStore().partie).toBeNull()
    // Rien n'arrive plus de la partie (le dessin de Tom ne vient plus)
    const avant = b.serveur.recuPar.get(b.lea)!.length
    jouer(b, b.tom, 'dessiner', trait([[20, 20]], { id: 2 }))
    await avancer(0)
    expect(
      b.serveur.recuPar
        .get(b.lea)!
        .slice(avant)
        .filter((m) => m.type.startsWith('game.')),
    ).toEqual([])

    await bouton(b, 'Retour dans la partie')!.trigger('click')
    await avancer(0)
    expect(titre(b)).toBe('Trouve le mot.')
    expect(envoyes(b, 'game.join')).toHaveLength(2)
    expect(b.app.page.findComponent(ZoneDessin).props('actions')).toHaveLength(2)
    expect(b.reseau.sockets).toHaveLength(1)
  })

  it('une partie que le serveur ne connait plus : trois phrases et le retour a la salle', async () => {
    const b = await partieLancee({ lancer: false })
    lancer(b, b.tom)
    // Le serveur oublie la partie avant la premiere jonction : game.join repond PARTIE_INTROUVABLE
    const id = partieId(b)
    b.serveur.parties.delete(id)
    const salle = b.back.salles.get(CODE)!
    const memoire = salle.partie
    salle.partie = { jeu: 'dessine-des-mots', id: '0193f8a0-0000-7000-8000-00000000ffff' }
    await attendreLeJeu(b)
    expect(b.app.page.text()).toContain('Cette partie n’existe plus.')
    salle.partie = memoire
    await bouton(b, 'Retour à la salle')!.trigger('click')
    await avancer(0)
    expect(chemin(b)).toBe(`/salle/${CODE}`)
  })
})
