import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
  type WebSocketRoute,
} from '@playwright/test'

import { HAUTEUR, LARGEUR, PALETTES } from '../src/fonctionnalites/dessin'

// Parcours COMPLET contre le VRAI back (make e2e-reel) : aucun faux back. (Seul le WebSocket du parcours « a trois » passe par un
// relais transparent : il lit ce que chaque navigateur recoit, et sait couper la ligne pour de vrai.)
// Il cree de vrais joueurs et de vraies salles (temporaires, 8 h au plus) avec des pseudos factices.
// Les pseudos portent une marque d'essai : un nom propre n'est jamais utilise.
const marque = Math.random().toString(36).slice(2, 5).toUpperCase()

async function ouvrirJoueur(browser: Browser) {
  const contexte = await browser.newContext({ locale: 'fr-FR' })
  const page = await contexte.newPage()
  const erreursConsole: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') erreursConsole.push(m.text())
  })
  return { contexte, page, erreursConsole }
}

async function codeAffiche(page: Page): Promise<string> {
  const epele = (await page.locator('h1 .sr-only').textContent()) ?? ''
  return epele.replaceAll(' ', '')
}

test('parcours reel : creer, inviter par lien, voir arriver, rafraichir, quitter', async ({
  browser,
}) => {
  const lea = await ouvrirJoueur(browser)
  const tom = await ouvrirJoueur(browser)
  const zoe = await ouvrirJoueur(browser)
  const pseudoLea = `Lea${marque}`
  const pseudoTom = `Tom${marque}`
  try {
    // Lea : premier passage, pseudo, creer la salle
    await lea.page.goto('/')
    await expect(
      lea.page.getByRole('heading', { level: 1, name: 'Choisis ton pseudo' }),
    ).toBeVisible()
    await lea.page.getByLabel('Ton pseudo').fill(pseudoLea)
    await lea.page.getByRole('button', { name: 'Continuer' }).click()
    await expect(
      lea.page.getByRole('heading', { level: 1, name: `Salut ${pseudoLea}` }),
    ).toBeVisible()
    await lea.page.getByRole('button', { name: 'Créer une salle' }).click()
    await expect(lea.page.getByText('1 joueur sur 8')).toBeVisible()
    const code = await codeAffiche(lea.page)
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/)
    await expect(lea.page).toHaveURL(new RegExp(`/salle/${code}$`))

    // Tom : le lien d'invitation, un pseudo, dans la salle
    await tom.page.goto(`/salle/${code}`)
    await expect(tom.page.getByText(`Tu es invité dans la salle ${code}.`)).toBeVisible()
    await tom.page.getByLabel('Ton pseudo').fill(pseudoTom)
    await tom.page.getByRole('button', { name: 'Rejoindre la salle' }).click()
    await expect(tom.page.getByText('2 joueurs sur 8')).toBeVisible()
    const listeTom = tom.page.getByRole('list', { name: 'Joueurs dans la salle' })
    await expect(listeTom).toContainText(pseudoLea)
    await expect(listeTom).toContainText('Hôte')

    // Lea le voit arriver sans recharger
    await expect(lea.page.getByText('2 joueurs sur 8')).toBeVisible({ timeout: 10_000 })
    await expect(lea.page.getByRole('list', { name: 'Joueurs dans la salle' })).toContainText(
      pseudoTom,
    )

    // Zoe arrive aussi par le lien
    await zoe.page.goto(`/salle/${code}`)
    await zoe.page.getByLabel('Ton pseudo').fill(`Zoe${marque}`)
    await zoe.page.getByRole('button', { name: 'Rejoindre la salle' }).click()
    await expect(zoe.page.getByText('3 joueurs sur 8')).toBeVisible()
    const uuidZoe = await zoe.page.evaluate(() => localStorage.getItem('sj.joueur'))

    // Rafraichir : meme salle, meme pseudo, aucun ecran de pseudo
    await tom.page.reload()
    await expect(tom.page.getByText('3 joueurs sur 8')).toBeVisible()
    await expect(tom.page.getByRole('list', { name: 'Joueurs dans la salle' })).toContainText(
      pseudoTom,
    )
    expect(await zoe.page.evaluate(() => localStorage.getItem('sj.joueur'))).toBe(uuidZoe)

    // Lea est dans sa salle : le lien d'une autre salle lui demande, il ne la sort jamais de la sienne
    await lea.page.goto('/salle/W2X3Y4')
    await expect(
      lea.page.getByRole('heading', { level: 1, name: 'Tu es déjà dans une salle' }),
    ).toBeVisible()
    await lea.page.getByRole('button', { name: 'Rester dans ma salle' }).click()
    await expect(lea.page.getByText('3 joueurs sur 8')).toBeVisible()

    // Tom quitte (la question, puis « Quitter »), Zoe le voit partir
    await tom.page.getByRole('button', { name: 'Quitter la salle' }).click()
    await tom.page.getByRole('button', { name: 'Quitter', exact: true }).click()
    await expect(tom.page.getByRole('button', { name: 'Créer une salle' })).toBeVisible()
    await expect(zoe.page.getByText('2 joueurs sur 8')).toBeVisible({ timeout: 10_000 })
    await expect(zoe.page.getByRole('status')).toContainText(`${pseudoTom} a quitté la salle.`)

    // Un code qui n'existe pas
    await tom.page.goto('/salle/W2X3Y4')
    await expect(tom.page.getByText('Cette salle n’existe pas ou n’existe plus.')).toBeVisible()

    // Tom revient par le meme lien : il est de nouveau dans la salle
    await tom.page.goto(`/salle/${code}`)
    await expect(tom.page.getByText('3 joueurs sur 8')).toBeVisible()
  } finally {
    for (const joueur of [lea, tom, zoe]) {
      expect(joueur.erreursConsole.filter((m) => !m.includes('404') && !m.includes('403'))).toEqual(
        [],
      )
      await joueur.contexte.close()
    }
  }
})

test('parcours reel : un pseudo deja pris se corrige dans la salle, sans nouveau joueur', async ({
  browser,
}) => {
  const hote = await ouvrirJoueur(browser)
  const invite = await ouvrirJoueur(browser)
  try {
    await hote.page.goto('/')
    await hote.page.getByLabel('Ton pseudo').fill(`Eve${marque}`)
    await hote.page.getByRole('button', { name: 'Continuer' }).click()
    await hote.page.getByRole('button', { name: 'Créer une salle' }).click()
    await expect(hote.page.getByText('1 joueur sur 8')).toBeVisible()
    const code = await codeAffiche(hote.page)

    // L'invite choisit le meme pseudo (casse differente) : le back dit « deja pris »
    await invite.page.goto(`/salle/${code}`)
    await invite.page.getByLabel('Ton pseudo').fill(`eve${marque.toLowerCase()}`)
    await invite.page.getByRole('button', { name: 'Rejoindre la salle' }).click()
    await expect(
      invite.page.getByText('Quelqu’un a déjà ce pseudo dans cette salle.'),
    ).toBeVisible()
    const uuid = await invite.page.evaluate(() => localStorage.getItem('sj.joueur'))

    // Un autre pseudo : meme joueur (meme uuid), il entre sous ce pseudo
    await invite.page.getByLabel('Ton pseudo').fill(`Eve2${marque}`)
    await invite.page.getByRole('button', { name: 'Rejoindre la salle' }).click()
    await expect(invite.page.getByText('2 joueurs sur 8')).toBeVisible()
    expect(await invite.page.evaluate(() => localStorage.getItem('sj.joueur'))).toBe(uuid)
    await expect(invite.page.getByRole('list', { name: 'Joueurs dans la salle' })).toContainText(
      `Eve2${marque}`,
    )

    // Rafraichir : toujours sous ce pseudo
    await invite.page.reload()
    await expect(invite.page.getByRole('list', { name: 'Joueurs dans la salle' })).toContainText(
      `Eve2${marque}`,
    )
  } finally {
    for (const joueur of [hote, invite]) {
      expect(
        joueur.erreursConsole.filter(
          (m) =>
            !m.includes('404') && !m.includes('403') && !m.includes('409') && !m.includes('422'),
        ),
      ).toEqual([])
      await joueur.contexte.close()
    }
  }
})

test('parcours reel : changer de pseudo en salle (autre navigateur, meme place), pseudo pris, puis sans salle', async ({
  browser,
}) => {
  const lea = await ouvrirJoueur(browser)
  const tom = await ouvrirJoueur(browser)
  const pseudoLea = `Lia${marque}`
  const pseudoTom = `Tim${marque}`
  try {
    await lea.page.goto('/')
    await lea.page.getByLabel('Ton pseudo').fill(pseudoLea)
    await lea.page.getByRole('button', { name: 'Continuer' }).click()
    await lea.page.getByRole('button', { name: 'Créer une salle' }).click()
    await expect(lea.page.getByText('1 joueur sur 8')).toBeVisible()
    const code = await codeAffiche(lea.page)

    await tom.page.goto(`/salle/${code}`)
    await tom.page.getByLabel('Ton pseudo').fill(pseudoTom)
    await tom.page.getByRole('button', { name: 'Rejoindre la salle' }).click()
    await expect(tom.page.getByText('2 joueurs sur 8')).toBeVisible()
    await expect(lea.page.getByText('2 joueurs sur 8')).toBeVisible({ timeout: 10_000 })

    // Tom se renomme : un pseudo deja pris d'abord (casse ignoree), puis un libre
    await tom.page.getByRole('button', { name: /Changer de pseudo/ }).click()
    const dialogue = tom.page.getByRole('dialog', { name: 'Changer de pseudo' })
    await dialogue.getByLabel('Ton pseudo').fill(pseudoLea.toUpperCase())
    await dialogue.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialogue.getByText('Quelqu’un a déjà ce pseudo dans cette salle.')).toBeVisible()
    await dialogue.getByLabel('Ton pseudo').fill(`Tomas${marque}`)
    await dialogue.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialogue).toBeHidden()

    // Lea voit le nouveau nom a la meme place (2e), annonce comme un changement et non un depart
    const noms = lea.page.getByRole('list', { name: 'Joueurs dans la salle' }).locator('bdi')
    await expect(noms).toHaveText([pseudoLea, `Tomas${marque}`], { timeout: 10_000 })
    // (plusieurs `status` coexistent dans la salle : on cible celui de l'annonce)
    await expect(
      lea.page.getByRole('status').filter({ hasText: 's’appelle maintenant' }),
    ).toContainText(`${pseudoTom} s’appelle maintenant Tomas${marque}.`)

    // Rafraichir : toujours le nouveau pseudo, a la meme place
    await tom.page.reload()
    await expect(
      tom.page.getByRole('list', { name: 'Joueurs dans la salle' }).locator('bdi'),
    ).toHaveText([pseudoLea, `Tomas${marque}`])

    // Tom quitte la salle puis se renomme depuis l'accueil (sans salle) : le nom servira pour la prochaine
    await tom.page.getByRole('button', { name: 'Quitter la salle' }).click()
    await tom.page.getByRole('button', { name: 'Quitter', exact: true }).click()
    await expect(tom.page.getByRole('heading', { level: 1 })).toContainText(`Tomas${marque}`)
    await tom.page.getByRole('button', { name: 'Changer de pseudo' }).click()
    await dialogue.getByLabel('Ton pseudo').fill(`Tomi${marque}`)
    await dialogue.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(tom.page.getByRole('heading', { level: 1 })).toContainText(`Tomi${marque}`)
    await tom.page.goto(`/salle/${code}`)
    await expect(
      tom.page.getByRole('list', { name: 'Joueurs dans la salle' }).locator('bdi'),
    ).toHaveText([pseudoLea, `Tomi${marque}`])
  } finally {
    for (const joueur of [lea, tom]) {
      expect(
        joueur.erreursConsole.filter(
          (m) => !m.includes('404') && !m.includes('403') && !m.includes('409'),
        ),
      ).toEqual([])
      await joueur.contexte.close()
    }
  }
})

test('parcours reel : copier le code de la salle, le coller a l’accueil d’un autre joueur', async ({
  browser,
}) => {
  const lea = await ouvrirJoueur(browser)
  const tom = await ouvrirJoueur(browser)
  try {
    await lea.contexte.grantPermissions(['clipboard-read', 'clipboard-write'])

    // Lea cree la salle et copie le code avec le bouton a icone
    await lea.page.goto('/')
    await lea.page.getByLabel('Ton pseudo').fill(`Lea${marque}`)
    await lea.page.getByRole('button', { name: 'Continuer' }).click()
    await lea.page.getByRole('button', { name: 'Créer une salle' }).click()
    await expect(lea.page.getByText('1 joueur sur 8')).toBeVisible()
    const code = await codeAffiche(lea.page)
    await lea.page.getByRole('button', { name: 'Copier le code' }).click()
    await expect(lea.page.getByRole('status')).toHaveText('Code copié')
    const copie = await lea.page.evaluate(() => navigator.clipboard.readText())
    expect(copie).toBe(code)
    expect(copie).toMatch(/^[A-HJKMNP-Z2-9]{6}$/)

    // Tom colle ce code, tel quel, dans « Rejoindre » : il arrive dans la meme salle
    await tom.page.goto('/')
    await tom.page.getByLabel('Ton pseudo').fill(`Tom${marque}`)
    await tom.page.getByRole('button', { name: 'Continuer' }).click()
    await tom.page.getByLabel('Code de la salle').fill(copie)
    await tom.page.getByRole('button', { name: 'Rejoindre', exact: true }).click()
    await expect(tom.page.getByText('2 joueurs sur 8')).toBeVisible()
    await expect(tom.page).toHaveURL(new RegExp(`/salle/${code}$`))
  } finally {
    for (const joueur of [lea, tom]) {
      expect(
        joueur.erreursConsole.filter(
          (m) => !m.includes('404') && !m.includes('403') && !m.includes('409'),
        ),
      ).toEqual([])
      await joueur.contexte.close()
    }
  }
})

test('parcours reel : l’hote lance une partie, tout le monde passe au jeu, y revient en rechargeant, un retardataire y est amene', async ({
  browser,
}) => {
  const hote = await ouvrirJoueur(browser)
  const ami = await ouvrirJoueur(browser)
  const retard = await ouvrirJoueur(browser)
  try {
    await hote.page.goto('/')
    await hote.page.getByLabel('Ton pseudo').fill(`Hol${marque}`)
    await hote.page.getByRole('button', { name: 'Continuer' }).click()
    await hote.page.getByRole('button', { name: 'Créer une salle' }).click()
    await expect(hote.page.getByText('1 joueur sur 8')).toBeVisible()
    const code = await codeAffiche(hote.page)
    // Seul : « Lancer » est grise et dit pourquoi
    await expect(hote.page.getByRole('button', { name: /^Lancer / })).toBeDisabled()
    await expect(hote.page.getByText('Il faut au moins 2 joueurs.')).toBeVisible()

    await ami.page.goto(`/salle/${code}`)
    await ami.page.getByLabel('Ton pseudo').fill(`Ami${marque}`)
    await ami.page.getByRole('button', { name: 'Rejoindre la salle' }).click()
    await expect(ami.page.getByText('L’hôte va lancer la partie.')).toBeVisible()
    await expect(ami.page.getByRole('button', { name: /^Lancer / })).toHaveCount(0)

    // A deux, l'hote peut lancer ; tout le monde arrive sur l'ecran de jeu
    const lancer = hote.page.getByRole('button', { name: /^Lancer / })
    await expect(lancer).toBeEnabled({ timeout: 10_000 })
    await lancer.click()
    const adresseJeu = new RegExp(`/salle/${code}/jeu$`)
    await expect(hote.page).toHaveURL(adresseJeu, { timeout: 10_000 })
    await expect(ami.page).toHaveURL(adresseJeu, { timeout: 10_000 })

    // Recharger en pleine partie ramene au jeu
    await ami.page.reload()
    await expect(ami.page).toHaveURL(adresseJeu, { timeout: 10_000 })

    // Un retardataire ouvre le lien : il est amene a la partie
    await retard.page.goto(`/salle/${code}`)
    await retard.page.getByLabel('Ton pseudo').fill(`Ret${marque}`)
    await retard.page.getByRole('button', { name: 'Rejoindre la salle' }).click()
    await expect(retard.page).toHaveURL(adresseJeu, { timeout: 10_000 })

    // Retour a la salle : la partie est la, « Retour dans la partie » ramene au jeu
    await ami.page.getByRole('button', { name: 'Retour à la salle' }).click()
    await expect(ami.page.getByRole('button', { name: 'Retour dans la partie' })).toBeVisible()
    await ami.page.getByRole('button', { name: 'Retour dans la partie' }).click()
    await expect(ami.page).toHaveURL(adresseJeu)
  } finally {
    for (const joueur of [hote, ami, retard]) {
      expect(joueur.erreursConsole.filter((m) => !m.includes('404') && !m.includes('403'))).toEqual(
        [],
      )
      await joueur.contexte.close()
    }
  }
})

// ------------------------------------------------------------------------------------------------ « Dessine des mots » à trois

/** Un joueur de l'essai : son navigateur, ce que le serveur lui a envoyé, et sa ligne temps réel (qu'on peut couper). */
interface JoueurReel {
  pseudo: string
  contexte: BrowserContext
  page: Page
  erreursConsole: string[]
  /** Les messages que SON navigateur a reçus du serveur temps réel, lus en JSON. */
  trames: unknown[]
  ligne: Ligne
  /** Sa ligne a été coupée pendant l'essai (le réseau tombé fait du bruit dans sa console). */
  coupe: boolean
}

/** Le WebSocket d'un joueur passe par un relais transparent : on y lit ce qui arrive, et on peut le couper pour de vrai. */
interface Ligne {
  coupee: boolean
  relais: { page: WebSocketRoute; serveur: WebSocketRoute }[]
}

async function brancherLaLigne(page: Page, trames: unknown[]): Promise<Ligne> {
  const ligne: Ligne = { coupee: false, relais: [] }
  await page.routeWebSocket(/\/ws$/, (cote) => {
    if (ligne.coupee) {
      // Une ligne coupée n'accepte rien : la page voit la connexion se fermer aussitôt
      void cote.close({ code: 1001 })
      return
    }
    const serveur = cote.connectToServer()
    ligne.relais.push({ page: cote, serveur })
    cote.onMessage((message) => serveur.send(message))
    serveur.onMessage((message) => {
      trames.push(lireUneTrame(message))
      cote.send(message)
    })
    serveur.onClose((code) => void cote.close({ code }))
    cote.onClose(() => void serveur.close())
  })
  return ligne
}

function lireUneTrame(message: string | Buffer): unknown {
  try {
    return JSON.parse(String(message))
  } catch {
    return null
  }
}

async function ouvrirUnJoueur(browser: Browser, pseudo: string): Promise<JoueurReel> {
  const contexte = await browser.newContext({ locale: 'fr-FR' })
  const page = await contexte.newPage()
  const erreursConsole: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') erreursConsole.push(m.text())
  })
  const trames: unknown[] = []
  const ligne = await brancherLaLigne(page, trames)
  return { pseudo, contexte, page, erreursConsole, trames, ligne, coupe: false }
}

/** Coupe la ligne comme un tunnel ou un mode avion : le réseau tombe, le WebSocket se ferme, rien ne repart. */
async function couperLaLigne(joueur: JoueurReel): Promise<void> {
  joueur.ligne.coupee = true
  joueur.coupe = true
  await joueur.contexte.setOffline(true)
  for (const { page, serveur } of joueur.ligne.relais) {
    await serveur.close()
    await page.close({ code: 1001 })
  }
  joueur.ligne.relais = []
}

async function rendreLaLigne(joueur: JoueurReel): Promise<void> {
  joueur.ligne.coupee = false
  await joueur.contexte.setOffline(false)
}

const sansAccentNiTiret = (texte: string) =>
  texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[-\s]/g, '')

/**
 * Le mot est-il dans ces trames, a un endroit ou un devineur ne devrait rien lire ?
 * On regarde les VALEURS (jamais les noms de champs), sauf les mots du protocole (type, phase, role…) et ce que le joueur a
 * lui-meme tape (`texte`) : un mot du dictionnaire peut s'ecrire comme un role ou une phase (« dessin »).
 */
function motDansLesTrames(trames: unknown[], mot: string): boolean {
  const ignores = new Set(['type', 'jeu', 'phase', 'role', 'nom', 'texte'])
  const cherche = (valeur: unknown, cle = ''): boolean => {
    if (typeof valeur === 'string')
      return !ignores.has(cle) && sansAccentNiTiret(valeur) === sansAccentNiTiret(mot)
    if (Array.isArray(valeur)) return valeur.some((v) => cherche(v, cle))
    if (valeur !== null && typeof valeur === 'object')
      return Object.entries(valeur).some(([k, v]) => cherche(v, k))
    return false
  }
  return trames.some((trame) => cherche(trame))
}

/** Le mot et les trois propositions ont-ils fui vers ce joueur entre deux repères de ses trames ? */
function aFui(joueur: JoueurReel, depuis: number, jusque: number, mots: string[]): boolean {
  const lues = joueur.trames.slice(depuis, jusque)
  return mots.some((mot) => motDansLesTrames(lues, mot))
}

/** Les trames de chaque joueur, à un instant : un repère pour borner « avant la révélation ». */
const reperes = (joueurs: JoueurReel[]) => joueurs.map((j) => j.trames.length)

interface Manche {
  dessinateur: JoueurReel
  devineurs: JoueurReel[]
  mot: string
  /** Les trois mots proposés au dessinateur. */
  proposes: string[]
  /** Pour chaque joueur (dans l'ordre de `joueurs`), le nombre de trames reçues au début de la manche. */
  debuts: number[]
  joueurs: JoueurReel[]
}

/** Qui choisit le mot (le back décide, un joueur par manche), et qui devine. `null` : personne n'a encore le choix. */
async function quiDessine(joueurs: JoueurReel[]) {
  for (const dessinateur of joueurs) {
    const choix = dessinateur.page.getByRole('heading', {
      level: 1,
      name: 'Choisis un mot à dessiner.',
    })
    if (await choix.isVisible()) {
      return { dessinateur, devineurs: joueurs.filter((j) => j !== dessinateur) }
    }
  }
  return null
}

/** Le début d'une manche : le back désigne le dessinateur, qui touche un des trois mots ; les autres attendent puis cherchent. */
async function ouvrirLaManche(
  joueurs: JoueurReel[],
  numero: number,
  photos = false,
): Promise<Manche> {
  await expect.poll(() => quiDessine(joueurs), { timeout: 20_000 }).not.toBeNull()
  const qui = (await quiDessine(joueurs)) ?? {
    dessinateur: joueurs[0] as JoueurReel,
    devineurs: [],
  }
  const debuts = reperes(joueurs)
  const { dessinateur, devineurs } = qui
  for (const joueur of joueurs) {
    await expect(joueur.page.getByText(`Dessin ${numero} sur 3`)).toBeVisible({ timeout: 10_000 })
  }
  for (const devineur of devineurs) {
    await expect(
      devineur.page.getByRole('heading', { level: 1, name: /choisit un mot…$/ }),
    ).toBeVisible()
    await expect(devineur.page.getByRole('main').getByRole('list').getByRole('button')).toHaveCount(
      0,
    )
  }

  // Le dessinateur touche le premier des trois mots proposés
  const boutons = dessinateur.page.getByRole('main').getByRole('list').getByRole('button')
  await expect(boutons).toHaveCount(3)
  const proposes = await boutons.allInnerTexts()
  if (photos) {
    await photographier(dessinateur, 'choix-dessinateur', MOBILE)
    await photographier(devineurs[0] as JoueurReel, 'choix-attente', MOBILE)
  }
  await boutons.first().click()
  const titre = dessinateur.page.getByRole('heading', { level: 1, name: /^Dessine : / })
  await expect(titre).toBeVisible({ timeout: 10_000 })
  const mot = (await titre.innerText()).replace(/^Dessine : /, '')
  expect(sansAccentNiTiret(mot)).toBe(sansAccentNiTiret(proposes[0] ?? ''))
  for (const devineur of devineurs) {
    await expect(
      devineur.page.getByRole('heading', { level: 1, name: 'Trouve le mot.' }),
    ).toBeVisible({ timeout: 10_000 })
    await expect(devineur.page.getByLabel('Ta proposition')).toBeVisible()
    // Il connaît la longueur, pas le mot : un `_` par lettre
    await expect(devineur.page.getByText(/Le mot a \d+ lettres\./)).toBeAttached()
  }
  return { dessinateur, devineurs, mot, proposes, debuts, joueurs }
}

// ------------------------------------------------------------------------------------------------------------ les captures

/**
 * Captures de l'essai, à lire avant de conclure : `make e2e-reel-captures` (`CAPTURES=1`). Sans cela, rien n'est photographié.
 * Le même navigateur est remis à la taille et au thème voulus le temps d'une photo, puis retrouve les siens.
 */
const AVEC_CAPTURES = process.env.CAPTURES === '1'
const MOBILE = [
  { nom: '360x640-clair', largeur: 360, hauteur: 640, theme: 'light' },
  { nom: '360x640-sombre', largeur: 360, hauteur: 640, theme: 'dark' },
] as const
const TOUTES = [
  ...MOBILE,
  { nom: '1280x800-clair', largeur: 1280, hauteur: 800, theme: 'light' },
] as const

async function photographier(
  joueur: JoueurReel,
  ecran: string,
  variantes: readonly (typeof TOUTES)[number][] = TOUTES,
): Promise<void> {
  if (!AVEC_CAPTURES) return
  const taille = joueur.page.viewportSize()
  for (const v of variantes) {
    await joueur.page.setViewportSize({ width: v.largeur, height: v.hauteur })
    // « Mouvement réduit » ramène les transitions de couleur à presque rien : sans lui, une photo prise juste après le passage
    // du sombre au clair montre des boutons à mi-chemin (gris délavé), ce qui n'est pas ce que le joueur voit une fois posé.
    await joueur.page.emulateMedia({ colorScheme: v.theme, reducedMotion: 'reduce' })
    // Laisse la mise en page se refaire (le canevas se redessine) avant de photographier
    await joueur.page.evaluate(
      () =>
        new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))),
    )
    await joueur.page.screenshot({ path: `captures/essai-${ecran}-${v.nom}.png` })
  }
  if (taille !== null) await joueur.page.setViewportSize(taille)
  await joueur.page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' })
}

// ------------------------------------------------------------------------------------------------------------- le dessin

const BLANC = PALETTES.clair[0] ?? ''
const NOIR = PALETTES.clair[1] ?? ''
const ROUGE = PALETTES.clair[4] ?? ''

interface Case {
  x: number
  y: number
}

async function pointDeLEcran(page: Page, c: Case): Promise<{ x: number; y: number }> {
  const boite = await page.locator('canvas').boundingBox()
  if (boite === null) throw new Error('le canevas n’est pas affiché')
  return {
    x: boite.x + ((c.x + 0.5) * boite.width) / LARGEUR,
    y: boite.y + ((c.y + 0.5) * boite.height) / HAUTEUR,
  }
}

/** La couleur (#RRGGBB) du pixel du canevas à cette case de la grille. */
function couleurDuPixel(page: Page, c: Case): Promise<string> {
  return page.locator('canvas').evaluate((canevas, { x, y }) => {
    const donnees = (canevas as HTMLCanvasElement).getContext('2d')!.getImageData(x, y, 1, 1).data
    const hex = (v: number | undefined) => (v ?? 0).toString(16).padStart(2, '0')
    return `#${hex(donnees[0])}${hex(donnees[1])}${hex(donnees[2])}`.toUpperCase()
  }, c)
}

async function glisser(page: Page, de: Case, vers: Case): Promise<void> {
  const depart = await pointDeLEcran(page, de)
  const arrivee = await pointDeLEcran(page, vers)
  await page.mouse.move(depart.x, depart.y)
  await page.mouse.down()
  await page.mouse.move(arrivee.x, arrivee.y, { steps: 12 })
  await page.mouse.up()
}

async function choisirUnOutil(page: Page, nom: string): Promise<void> {
  const bouton = page.getByRole('button', { name: nom, exact: true })
  await bouton.click()
  await expect(bouton).toHaveAttribute('aria-pressed', 'true')
}

/** Le dessin apparaît chez ceux qui regardent : le pixel prend la couleur attendue (le dessinateur le voit tout de suite). */
async function verifierLePixel(joueurs: JoueurReel[], c: Case, couleur: string): Promise<void> {
  for (const joueur of joueurs) {
    await expect.poll(() => couleurDuPixel(joueur.page, c), { timeout: 10_000 }).toBe(couleur)
  }
}

/** Un trait au crayon, noir. */
async function dessinerUnTrait(manche: Manche): Promise<void> {
  await choisirUnOutil(manche.dessinateur.page, 'Crayon')
  await glisser(manche.dessinateur.page, { x: 40, y: 40 }, { x: 120, y: 40 })
  await verifierLePixel([manche.dessinateur, ...manche.devineurs], { x: 80, y: 40 }, NOIR)
}

/** Un rond en contour, puis le pot de peinture rouge DANS le rond : le rouge reste dedans, les autres le voient arriver. */
async function dessinerUneFormeEtLaRemplir(manche: Manche): Promise<void> {
  const page = manche.dessinateur.page
  const tous = [manche.dessinateur, ...manche.devineurs]
  await choisirUnOutil(page, 'Rond')
  await choisirUnOutil(page, 'Contour')
  await glisser(page, { x: 160, y: 60 }, { x: 240, y: 140 })
  await verifierLePixel(tous, { x: 200, y: 60 }, NOIR)
  await expect.poll(() => couleurDuPixel(page, { x: 200, y: 100 })).toBe(BLANC)
  await choisirUnOutil(page, 'Pot de peinture')
  await choisirUnOutil(page, 'rouge')
  const dedans = await pointDeLEcran(page, { x: 200, y: 100 })
  await page.mouse.click(dedans.x, dedans.y)
  await verifierLePixel(tous, { x: 200, y: 100 }, ROUGE)
  // Hors du rond, la feuille est restée blanche
  await verifierLePixel(tous, { x: 60, y: 200 }, BLANC)
}

// ---------------------------------------------------------------------------------------------------------- les propositions

async function proposer(devineur: JoueurReel, texte: string): Promise<void> {
  await devineur.page.getByLabel('Ta proposition').fill(texte)
  await devineur.page.getByRole('button', { name: 'Proposer' }).click()
}

/** Un mot inventé : le serveur répond « Pas ça », la proposition reste lisible, le champ est vidé et garde le focus. */
async function proposerUnFauxMot(devineur: JoueurReel): Promise<void> {
  await proposer(devineur, 'zzzqx')
  await expect(
    devineur.page.getByRole('list', { name: 'Tes propositions' }).getByText('Pas ça'),
  ).toBeVisible({ timeout: 10_000 })
  await expect(devineur.page.getByLabel('Ta proposition')).toHaveValue('')
}

async function proposerLeBonMot(devineur: JoueurReel, mot: string): Promise<void> {
  await devineur.page.getByLabel('Ta proposition').fill(mot)
  await devineur.page.getByLabel('Ta proposition').press('Enter')
}

/** Tout le monde voit que ce joueur a trouvé (sans voir le mot). */
async function verifierQuIlATrouve(pour: JoueurReel[], qui: JoueurReel): Promise<void> {
  for (const joueur of pour) {
    await expect(
      joueur.page
        .getByRole('list', { name: 'Joueurs de la partie' })
        .locator('li', { hasText: qui.pseudo })
        .getByText('a trouvé'),
    ).toBeVisible({ timeout: 10_000 })
  }
}

/** Les secondes que le compte à rebours affiche. */
async function secondesRestantes(page: Page): Promise<number> {
  const texte = await page.getByRole('timer').innerText()
  return Number(/(\d+) s/.exec(texte)?.[1] ?? Number.NaN)
}

// ------------------------------------------------------------------------------------------------------ révélation et points

async function attendreLaRevelation(manche: Manche, delaiMs: number): Promise<void> {
  for (const joueur of manche.joueurs) {
    await expect(
      joueur.page.getByRole('heading', { level: 1, name: `C’était : ${manche.mot}` }),
    ).toBeVisible({ timeout: delaiMs })
  }
}

interface LigneDePoints {
  pseudo: string
  gain: number
  total: number
}

/** Ce que la page affiche dans une liste de points (révélation : gain et total ; classement : total seul). */
async function lirePoints(
  page: Page,
  liste: 'Points de ce dessin' | 'Classement',
): Promise<LigneDePoints[]> {
  return page
    .getByRole('list', { name: liste })
    .locator('li')
    .evaluateAll((lignes) =>
      lignes.map((ligne) => {
        // innerText met chaque morceau de la ligne (pseudo, gain, total) sur sa propre ligne ; textContent les collerait
        const morceaux = (ligne as HTMLElement).innerText
          .split('\n')
          .map((m) => m.trim())
          .filter((m) => m !== '')
        const pseudo = (ligne.querySelector('bdi')?.textContent ?? '')
          .replace(/^\d+\.\s*/, '')
          .trim()
        const gain = morceaux.map((m) => /^\+(\d+)$/.exec(m)?.[1]).find((m) => m !== undefined)
        const total = morceaux
          .map((m) => /^(\d+) points?$/.exec(m)?.[1])
          .find((m) => m !== undefined)
        return { pseudo, gain: Number(gain ?? 0), total: Number(total ?? Number.NaN) }
      }),
    )
}

const gainsParPseudo = (lignes: LigneDePoints[]) => new Map(lignes.map((l) => [l.pseudo, l.gain]))

/** Les erreurs de console d'un joueur (hors refus attendus du back et, pour qui a été coupé, hors réseau tombé). */
function erreursInattendues(joueur: JoueurReel): string[] {
  // (« willReadFrequently » : l'avertissement vient des lectures de pixels du TEST ; l'application ne lit jamais le canevas)
  const attendues = ['404', '403', 'willReadFrequently']
  if (joueur.coupe) attendues.push('ERR_INTERNET_DISCONNECTED', 'WebSocket')
  return joueur.erreursConsole.filter((m) => !attendues.some((a) => m.includes(a)))
}

/** Le dessin complet de la manche (gain de chacun) tel que la page le montre à la révélation. */
async function gainsDeLaManche(joueur: JoueurReel): Promise<Map<string, number>> {
  return gainsParPseudo(await lirePoints(joueur.page, 'Points de ce dessin'))
}

/** Ce que chacun a gagné en tout, d'après la somme des gains de chaque révélation. */
function cumuler(manches: Map<string, number>[]): Map<string, number> {
  const total = new Map<string, number>()
  for (const gains of manches)
    for (const [pseudo, gain] of gains) total.set(pseudo, (total.get(pseudo) ?? 0) + gain)
  return total
}

test('parcours reel : une partie de « Dessine des mots » à trois, du lancement au classement, avec une coupure', async ({
  browser,
}) => {
  // Le vrai temps passe : 3 dessins, dont un qui va jusqu'au bout des 30 secondes, et 3 révélations de 6 secondes
  test.setTimeout(240_000)
  const ana = await ouvrirUnJoueur(browser, `Ana${marque}`)
  const bob = await ouvrirUnJoueur(browser, `Bob${marque}`)
  const cleo = await ouvrirUnJoueur(browser, `Cleo${marque}`)
  const joueurs = [ana, bob, cleo]
  try {
    // ---- La salle : Ana la crée, Bob et Cléo arrivent par le lien
    await ana.page.goto('/')
    await ana.page.getByLabel('Ton pseudo').fill(ana.pseudo)
    await ana.page.getByRole('button', { name: 'Continuer' }).click()
    await ana.page.getByRole('button', { name: 'Créer une salle' }).click()
    await expect(ana.page.getByText('1 joueur sur 8')).toBeVisible()
    const code = await codeAffiche(ana.page)
    for (const ami of [bob, cleo]) {
      await ami.page.goto(`/salle/${code}`)
      await ami.page.getByLabel('Ton pseudo').fill(ami.pseudo)
      await ami.page.getByRole('button', { name: 'Rejoindre la salle' }).click()
      await expect(ami.page.getByText('L’hôte va lancer la partie.')).toBeVisible()
    }
    await expect(ana.page.getByText('3 joueurs sur 8')).toBeVisible({ timeout: 10_000 })

    // ---- Le lancement : tout le monde passe à l'écran de jeu
    const lancer = ana.page.getByRole('button', { name: /^Lancer / })
    await expect(lancer).toBeEnabled({ timeout: 10_000 })
    await lancer.click()
    for (const joueur of joueurs) {
      await expect(joueur.page).toHaveURL(new RegExp(`/salle/${code}/jeu$`), { timeout: 10_000 })
    }

    // ================================================================ Dessin 1 : un dessin complet, un 2e devineur plus tard
    const m1 = await ouvrirLaManche(joueurs, 1, true)
    const [a1, b1] = m1.devineurs as [JoueurReel, JoueurReel]
    await dessinerUnTrait(m1)
    await dessinerUneFormeEtLaRemplir(m1)
    // Le compte à rebours est celui du serveur : il part de 30 s au plus et descend tout seul
    const avant = await secondesRestantes(b1.page)
    expect(avant).toBeLessThanOrEqual(30)
    await expect.poll(() => secondesRestantes(b1.page), { timeout: 10_000 }).toBeLessThan(avant)
    // Un premier devineur se trompe, puis trouve ; les autres le voient, sans voir le mot
    await proposerUnFauxMot(a1)
    await proposerLeBonMot(a1, m1.mot)
    await expect(a1.page.getByText('Tu as trouvé le mot. Attends les autres.')).toBeVisible({
      timeout: 10_000,
    })
    await verifierQuIlATrouve([m1.dessinateur, b1], a1)
    // Le deuxième devineur cherche encore : la partie continue pour lui, il a toujours son champ
    await expect(b1.page.getByRole('heading', { level: 1, name: 'Trouve le mot.' })).toBeVisible()
    await expect(b1.page.getByLabel('Ta proposition')).toBeVisible()
    await proposerUnFauxMot(b1)
    await photographier(m1.dessinateur, 'dessin-dessinateur')
    await photographier(b1, 'dessin-devineur')
    await photographier(a1, 'a-trouve-devineur', MOBILE)
    // (et ça fait un moment : il trouvera plus tard que le premier)
    await expect
      .poll(() => secondesRestantes(b1.page), { timeout: 10_000 })
      .toBeLessThanOrEqual(avant - 2)
    // Le mot n'a fui vers aucun devineur : ni lui, ni les deux autres mots proposés, avant la fin de la manche
    const avantLeDernier = reperes(joueurs)
    for (const devineur of m1.devineurs) {
      const i = joueurs.indexOf(devineur)
      expect(
        aFui(devineur, m1.debuts[i] ?? 0, avantLeDernier[i] ?? 0, [m1.mot, ...m1.proposes]),
      ).toBe(false)
    }
    // (le dessinateur, lui, a bien reçu le mot et les trois propositions : le contrôle voit ce qu'il doit voir)
    const iDessinateur = joueurs.indexOf(m1.dessinateur)
    expect(
      aFui(m1.dessinateur, m1.debuts[iDessinateur] ?? 0, avantLeDernier[iDessinateur] ?? 0, [
        m1.mot,
        ...m1.proposes,
      ]),
    ).toBe(true)
    await proposerLeBonMot(b1, m1.mot)
    // Tous ont trouvé : la révélation arrive tout de suite, avec le mot et les points pour les trois
    await attendreLaRevelation(m1, 10_000)
    await photographier(m1.dessinateur, 'revelation-dessinateur', MOBILE)
    await photographier(b1, 'revelation-devineur', MOBILE)
    const gains1 = await Promise.all(joueurs.map((j) => lirePoints(j.page, 'Points de ce dessin')))
    for (const lignes of gains1) expect(lignes).toHaveLength(3)
    expect(gains1[0]).toEqual(gains1[1])
    expect(gains1[1]).toEqual(gains1[2])
    const g1 = gainsParPseudo(gains1[0] ?? [])
    expect(g1.get(a1.pseudo)).toBeGreaterThan(0)
    expect(g1.get(b1.pseudo)).toBeGreaterThan(0)
    // (le premier à trouver gagne plus que le suivant : le temps compte)
    expect(g1.get(a1.pseudo)).toBeGreaterThanOrEqual(g1.get(b1.pseudo) ?? 0)

    // ================================================================ Dessin 2 : une coupure et une reprise en plein dessin
    const m2 = await ouvrirLaManche(joueurs, 2)
    const [a2, b2] = m2.devineurs as [JoueurReel, JoueurReel]
    await dessinerUnTrait(m2)
    // b2 perd sa ligne (tunnel) : le bandeau le dit après 2 secondes, il n'y a rien à faire
    await couperLaLigne(b2)
    await expect(b2.page.getByText('On te reconnecte…')).toBeVisible({ timeout: 15_000 })
    await photographier(b2, 'coupure-reconnexion', MOBILE)
    // Pendant ce temps, le dessin continue et un autre devineur trouve
    await dessinerUneFormeEtLaRemplir({ ...m2, devineurs: [a2] })
    await proposerLeBonMot(a2, m2.mot)
    await verifierQuIlATrouve([m2.dessinateur], a2)
    // Le réseau revient : b2 reprend tout seul, avec le dessin fait en son absence et qui a déjà trouvé
    await rendreLaLigne(b2)
    await expect(b2.page.getByText('On te reconnecte…')).toBeHidden({ timeout: 20_000 })
    await expect(b2.page.getByRole('heading', { level: 1, name: 'Trouve le mot.' })).toBeVisible()
    await verifierLePixel([b2], { x: 80, y: 40 }, NOIR)
    await verifierLePixel([b2], { x: 200, y: 100 }, ROUGE)
    await verifierQuIlATrouve([b2], a2)
    expect(await secondesRestantes(b2.page)).toBeLessThanOrEqual(30)
    const avantLeDernier2 = reperes(joueurs)
    for (const devineur of m2.devineurs) {
      const i = joueurs.indexOf(devineur)
      expect(
        aFui(devineur, m2.debuts[i] ?? 0, avantLeDernier2[i] ?? 0, [m2.mot, ...m2.proposes]),
      ).toBe(false)
    }
    await proposerLeBonMot(b2, m2.mot)
    await attendreLaRevelation(m2, 10_000)
    const g2 = await gainsDeLaManche(m2.dessinateur)
    expect(g2.get(a2.pseudo)).toBeGreaterThan(0)
    expect(g2.get(b2.pseudo)).toBeGreaterThan(0)

    // ================================================================ Dessin 3 : un devineur ne trouve pas, le temps passe pour de vrai
    const m3 = await ouvrirLaManche(joueurs, 3)
    const [a3, b3] = m3.devineurs as [JoueurReel, JoueurReel]
    await dessinerUnTrait(m3)
    await proposerLeBonMot(a3, m3.mot)
    await verifierQuIlATrouve([m3.dessinateur, b3], a3)
    expect(await secondesRestantes(b3.page)).toBeLessThanOrEqual(30)
    // b3 ne propose rien : c'est le temps qui finit le dessin (30 secondes au plus), pas un clic
    await expect(b3.page.getByRole('heading', { level: 1, name: 'Trouve le mot.' })).toBeVisible()
    const avantLeDernier3 = reperes(joueurs)
    for (const devineur of m3.devineurs) {
      const i = joueurs.indexOf(devineur)
      expect(
        aFui(devineur, m3.debuts[i] ?? 0, avantLeDernier3[i] ?? 0, [m3.mot, ...m3.proposes]),
      ).toBe(false)
    }
    await attendreLaRevelation(m3, 45_000)
    const g3 = await gainsDeLaManche(b3)
    expect(g3.get(b3.pseudo)).toBe(0)
    expect(g3.get(a3.pseudo)).toBeGreaterThan(0)

    // ================================================================ La fin : le classement, le même pour tous, puis « Rejouer »
    for (const joueur of joueurs) {
      await expect(
        joueur.page.getByRole('heading', { level: 1, name: 'La partie est finie.' }),
      ).toBeVisible({ timeout: 20_000 })
    }
    const classements = await Promise.all(joueurs.map((j) => lirePoints(j.page, 'Classement')))
    for (const lignes of classements) expect(lignes).toHaveLength(3)
    expect(classements[0]).toEqual(classements[1])
    expect(classements[1]).toEqual(classements[2])
    const finale = classements[0] ?? []
    // Du plus haut au plus bas ; chacun a ce qu'il a gagné aux trois dessins (le dessinateur compris)
    expect(finale.map((l) => l.total)).toEqual(finale.map((l) => l.total).sort((x, y) => y - x))
    expect(finale[0]?.total).toBeGreaterThan(0)
    const cumul = cumuler([g1, g2, g3])
    for (const ligne of finale) expect(ligne.total).toBe(cumul.get(ligne.pseudo))
    expect(finale.map((l) => l.pseudo).sort()).toEqual([ana.pseudo, bob.pseudo, cleo.pseudo].sort())
    await photographier(ana, 'fin-hote')
    await photographier(bob, 'fin-invite', MOBILE)
    // Seul l'hôte relance
    await expect(bob.page.getByText('L’hôte peut relancer une partie.')).toBeVisible({
      timeout: 10_000,
    })
    await expect(cleo.page.getByRole('button', { name: 'Rejouer' })).toHaveCount(0)
    await ana.page.getByRole('button', { name: 'Rejouer' }).click()
    // Une nouvelle partie : trois dessins à nouveau, les points repartent de zéro
    const rejouee = await ouvrirLaManche(joueurs, 1)
    for (const joueur of rejouee.joueurs) {
      await expect(joueur.page.getByRole('list', { name: 'Classement' })).toHaveCount(0)
    }
  } finally {
    for (const joueur of joueurs) {
      expect(erreursInattendues(joueur)).toEqual([])
      await joueur.contexte.close()
    }
  }
})
