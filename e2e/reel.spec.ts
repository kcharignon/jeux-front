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
    // (« On te reconnecte… » est aussi un status : ici le WebSocket est refuse par le back, l'origine de ce serveur d'essai n'etant
    // pas dans REALTIME_ORIGINES, et la salle se lit alors en repli)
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
