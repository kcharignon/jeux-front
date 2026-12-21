import { expect, test, type Browser, type Page } from '@playwright/test'

// Parcours COMPLET contre le VRAI back (make e2e-reel) : aucune interception, aucun faux back.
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
  return { contexte, page, erreursConsole, trames: ecouterLesTrames(page) }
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

interface JoueurReel {
  page: Page
  /** Les trames que son navigateur a recues du serveur temps reel. */
  trames: unknown[]
}

/** Qui choisit le mot (le back decide), et qui devine. `null` : personne n'a encore le choix. */
async function quiDessine(joueurs: [JoueurReel, JoueurReel]) {
  for (const [i, dessinateur] of joueurs.entries()) {
    const choix = dessinateur.page.getByRole('heading', {
      level: 1,
      name: 'Choisis un mot à dessiner.',
    })
    if (await choix.isVisible()) return { dessinateur, devineur: joueurs[1 - i] as JoueurReel }
  }
  return null
}

/** Un trait en diagonale sur le canevas du dessinateur. */
async function tracerUnTrait(page: Page): Promise<void> {
  const boite = await page.locator('canvas').boundingBox()
  if (boite === null) throw new Error('le canevas n’est pas affiche')
  await page.mouse.move(boite.x + boite.width * 0.2, boite.y + boite.height * 0.3)
  await page.mouse.down()
  await page.mouse.move(boite.x + boite.width * 0.8, boite.y + boite.height * 0.7, { steps: 12 })
  await page.mouse.up()
}

/** Le nombre de cases du canevas qui ne sont pas du fond : « il y a un dessin ». */
function casesColorees(page: Page): Promise<number> {
  return page.locator('canvas').evaluate((c) => {
    const d = (c as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 320, 240).data
    const fond = `${d[0]},${d[1]},${d[2]}`
    let n = 0
    for (let i = 0; i < d.length; i += 4) if (`${d[i]},${d[i + 1]},${d[i + 2]}` !== fond) n++
    return n
  })
}

/** Les trames que le navigateur d'un joueur recoit du serveur temps reel, lues en JSON (une trame illisible est ignoree). */
function ecouterLesTrames(page: Page): unknown[] {
  const trames: unknown[] = []
  page.on('websocket', (ws) =>
    ws.on('framereceived', (trame) => {
      try {
        trames.push(JSON.parse(String(trame.payload)))
      } catch {
        // pas du JSON : ce n'est pas un message du protocole
      }
    }),
  )
  return trames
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

test('parcours reel : une partie de « Dessine des mots » — choisir, dessiner, deviner, reveler', async ({
  browser,
}) => {
  test.setTimeout(90_000)
  const hote = await ouvrirJoueur(browser)
  const ami = await ouvrirJoueur(browser)
  try {
    await hote.page.goto('/')
    await hote.page.getByLabel('Ton pseudo').fill(`Dol${marque}`)
    await hote.page.getByRole('button', { name: 'Continuer' }).click()
    await hote.page.getByRole('button', { name: 'Créer une salle' }).click()
    await expect(hote.page.getByText('1 joueur sur 8')).toBeVisible()
    const code = await codeAffiche(hote.page)
    await ami.page.goto(`/salle/${code}`)
    await ami.page.getByLabel('Ton pseudo').fill(`Dam${marque}`)
    await ami.page.getByRole('button', { name: 'Rejoindre la salle' }).click()
    await expect(ami.page.getByText('L’hôte va lancer la partie.')).toBeVisible()
    const lancer = hote.page.getByRole('button', { name: /^Lancer / })
    await expect(lancer).toBeEnabled({ timeout: 10_000 })
    await lancer.click()

    // Choix : le back decide qui dessine en premier ; l'autre attend
    await expect.poll(() => quiDessine([hote, ami]), { timeout: 15_000 }).not.toBeNull()
    const { dessinateur, devineur } = (await quiDessine([hote, ami])) ?? {
      dessinateur: hote,
      devineur: ami,
    }
    await expect(
      devineur.page.getByRole('heading', { level: 1, name: /choisit un mot…$/ }),
    ).toBeVisible()
    await expect(devineur.page.getByRole('button', { name: /^(?!Retour)/ })).toHaveCount(0)

    // Le dessinateur touche l'un des trois mots (tire au sort par le back : on lit ce qui est propose)
    const mots = dessinateur.page.getByRole('main').getByRole('list').getByRole('button')
    await expect(mots).toHaveCount(3)
    const proposes = await mots.allInnerTexts()
    await mots.first().click()
    const titreDessinateur = dessinateur.page.getByRole('heading', {
      level: 1,
      name: /^Dessine : /,
    })
    await expect(titreDessinateur).toBeVisible({ timeout: 10_000 })
    const mot = (await titreDessinateur.innerText()).replace(/^Dessine : /, '')
    expect(sansAccentNiTiret(mot)).toBe(sansAccentNiTiret(proposes[0] ?? ''))

    // Dessin : le devineur voit le nombre de lettres, pas le mot
    await expect(
      devineur.page.getByRole('heading', { level: 1, name: 'Trouve le mot.' }),
    ).toBeVisible({ timeout: 10_000 })
    await expect(devineur.page.getByLabel('Ta proposition')).toBeVisible()
    await expect(dessinateur.page.getByLabel('Ta proposition')).toHaveCount(0)

    // Un trait du dessinateur arrive chez le devineur
    await tracerUnTrait(dessinateur.page)
    await expect.poll(() => casesColorees(devineur.page), { timeout: 10_000 }).toBeGreaterThan(50)

    // Le secret : ce que le devineur a recu jusqu'ici ne contient pas le mot (ni vue.mot, ni les trois mots proposes)
    expect(motDansLesTrames(devineur.trames, mot)).toBe(false)
    for (const propose of proposes) expect(motDansLesTrames(devineur.trames, propose)).toBe(false)

    // Un mauvais essai (inventé, sans lien avec un mot du dictionnaire), puis le bon
    const proposition = devineur.page.getByLabel('Ta proposition')
    await proposition.fill('zzzqx')
    await devineur.page.getByRole('button', { name: 'Proposer' }).click()
    await expect(
      devineur.page.getByRole('list', { name: 'Tes propositions' }).getByText('Pas ça'),
    ).toBeVisible({ timeout: 10_000 })
    await proposition.fill(mot)
    await proposition.press('Enter')

    // Le seul devineur a trouve : le back n'attend pas la fin du temps, il passe tout de suite a la revelation (le mot pour les deux)
    for (const joueur of [hote, ami]) {
      await expect(
        joueur.page.getByRole('heading', { level: 1, name: `C’était : ${mot}` }),
      ).toBeVisible({ timeout: 15_000 })
      await expect(joueur.page.getByRole('list', { name: 'Points de ce dessin' })).toBeVisible()
    }
    // Le devineur a ete prevenu, sans qu'on lui redise le mot
    await expect(devineur.page.getByRole('status').filter({ hasText: 'Bravo' })).toContainText(
      'Bravo, tu as trouvé.',
    )
  } finally {
    for (const joueur of [hote, ami]) {
      expect(joueur.erreursConsole.filter((m) => !m.includes('404') && !m.includes('403'))).toEqual(
        [],
      )
      await joueur.contexte.close()
    }
  }
})
