import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { aleatoire, annuler, casesColorees, forme, remplir, trait } from '../../../tests/dessin'
import { empreinteGrille } from './empreinte'
import { rejouer } from './rejouer'
import { FORMES, HAUTEUR, LARGEUR, type Action, type Forme, type Point } from './types'

// Les VECTEURS D'ESSAI : des listes d'actions et l'empreinte (SHA-256) de la grille qu'elles doivent donner. Ils sont dans
// docs/dessin-vecteurs.json pour que le back (ou un autre client) rejoue les memes listes et verifie les memes empreintes.
// Ce fichier est GENERE : apres un changement VOLONTAIRE de la rasterisation (donc de docs/dessin.md), `make dessin-vecteurs`.
const FICHIER = resolve(process.cwd(), 'docs/dessin-vecteurs.json')

interface Definition {
  readonly nom: string
  readonly description: string
  readonly actions: readonly Action[]
}

function aLaMain(): Definition[] {
  const traitDe = (id: number, couleur: number, epaisseur: number, ...points: Point[]) =>
    trait(points, { id, couleur, epaisseur })
  return [
    {
      nom: 'tampons-quatre-epaisseurs',
      description:
        'Un point par trait, aux quatre epaisseurs (2, 4, 8 et 16 cases), pose en des endroits differents.',
      actions: [
        traitDe(1, 1, 0, [40, 40]),
        traitDe(2, 4, 1, [80, 40]),
        traitDe(3, 11, 2, [140, 60]),
        traitDe(4, 8, 3, [220, 100]),
      ],
    },
    {
      nom: 'traits-droites',
      description:
        'Horizontale, verticale, diagonales et pentes douces ou raides, aux quatre epaisseurs.',
      actions: [
        traitDe(1, 1, 0, [10, 20], [300, 20]),
        traitDe(2, 4, 1, [10, 40], [10, 220]),
        traitDe(3, 11, 2, [30, 60], [180, 210]),
        traitDe(4, 8, 3, [300, 30], [120, 200]),
        traitDe(5, 5, 0, [20, 100], [310, 107]),
        traitDe(6, 12, 1, [200, 40], [214, 230]),
      ],
    },
    {
      nom: 'trait-en-zigzag',
      description: 'Un trait de huit points, epaisseur 8.',
      actions: [
        traitDe(
          1,
          9,
          2,
          [20, 200],
          [60, 40],
          [100, 200],
          [140, 40],
          [180, 200],
          [220, 40],
          [260, 200],
          [300, 40],
        ),
      ],
    },
    {
      nom: 'trait-par-morceaux',
      description:
        'Un trait envoye en quatre morceaux de meme id (fin sur le dernier) vaut le trait entier.',
      actions: [
        trait(
          [
            [20, 20],
            [60, 80],
          ],
          { id: 7, couleur: 6, epaisseur: 2, fin: false },
        ),
        trait([[100, 50]], { id: 7, couleur: 6, epaisseur: 2, fin: false }),
        trait(
          [
            [140, 140],
            [200, 90],
            [260, 160],
          ],
          { id: 7, couleur: 6, epaisseur: 2, fin: false },
        ),
        trait([[300, 40]], { id: 7, couleur: 6, epaisseur: 2, fin: true }),
      ],
    },
    {
      nom: 'traits-ids-distincts',
      description:
        'Un morceau d’un autre id ouvre un autre trait (pas de segment entre eux) ; un id repris apres sa fin aussi.',
      actions: [
        trait([[20, 20]], { id: 1, couleur: 4, epaisseur: 1, fin: false }),
        trait([[100, 100]], { id: 2, couleur: 11, epaisseur: 1, fin: false }),
        trait([[180, 20]], { id: 2, couleur: 11, epaisseur: 1, fin: true }),
        trait([[20, 120]], { id: 2, couleur: 8, epaisseur: 1, fin: true }),
        trait([[60, 180]], { id: 1, couleur: 4, epaisseur: 1, fin: true }),
      ],
    },
    {
      nom: 'traits-aux-bords',
      description:
        'Traits epais le long des bords et dans les quatre coins : tout ce qui sort de la grille est rogne.',
      actions: [
        traitDe(1, 4, 3, [0, 0], [LARGEUR - 1, 0]),
        traitDe(2, 11, 3, [LARGEUR - 1, 0], [LARGEUR - 1, HAUTEUR - 1]),
        traitDe(3, 8, 3, [LARGEUR - 1, HAUTEUR - 1], [0, HAUTEUR - 1]),
        traitDe(4, 12, 3, [0, HAUTEUR - 1], [0, 0]),
        traitDe(5, 1, 2, [0, 0], [LARGEUR - 1, HAUTEUR - 1]),
        traitDe(6, 6, 2, [LARGEUR - 1, 0], [0, HAUTEUR - 1]),
      ],
    },
    ...FORMES.flatMap((nom): Definition[] => [
      {
        nom: `${nom}-pleins-quatre-sens`,
        description: `Un ${nom} plein dans chacun des quatre sens de glissement, et un glissement nul (une case).`,
        actions: [
          forme(nom, [40, 40], [90, 80], { couleur: 4 }),
          forme(nom, [230, 40], [190, 90], { couleur: 11 }),
          forme(nom, [90, 150], [40, 120], { couleur: 8 }),
          forme(nom, [230, 150], [180, 200], { couleur: 12 }),
          forme(nom, [150, 120], [150, 120], { couleur: 1 }),
        ],
      },
      {
        nom: `${nom}-contours-quatre-epaisseurs`,
        description: `Un ${nom} en contour, aux quatre epaisseurs, de plus en plus grand.`,
        actions: [
          forme(nom, [10, 10], [40, 40], { plein: false, epaisseur: 0, couleur: 4 }),
          forme(nom, [60, 10], [110, 60], { plein: false, epaisseur: 1, couleur: 11 }),
          forme(nom, [130, 10], [200, 80], { plein: false, epaisseur: 2, couleur: 8 }),
          forme(nom, [20, 100], [140, 220], { plein: false, epaisseur: 3, couleur: 12 }),
          forme(nom, [200, 100], [210, 106], { plein: false, epaisseur: 3, couleur: 5 }),
        ],
      },
    ]),
    {
      nom: 'formes-hors-grille',
      description:
        'Des formes dont la case englobante depasse la grille par chaque cote : seule la partie visible est peinte.',
      actions: [
        forme('carre', [300, 100], [310, 160], { couleur: 4 }),
        forme('rond', [20, 200], [10, 230], { couleur: 11 }),
        forme('triangle', [310, 10], [319, 60], { couleur: 8, plein: false }),
        forme('rond', [100, 5], [110, 0], { couleur: 12, plein: false }),
        forme('carre', [0, 0], [LARGEUR - 1, HAUTEUR - 1], {
          couleur: 2,
          plein: false,
          epaisseur: 1,
        }),
      ],
    },
    {
      nom: 'remplir-feuille-vierge',
      description:
        'Le pot de peinture sur la feuille vierge la remplit toute ; une forme dessus, puis le pot dans la forme.',
      actions: [
        remplir(5, 5, 15),
        forme('rond', [100, 60], [200, 160], { plein: false, epaisseur: 1, couleur: 1 }),
        remplir(150, 110, 6),
        remplir(0, 0, 10),
      ],
    },
    {
      nom: 'remplir-formes-fermees',
      description:
        'Des contours fermes de chaque forme, remplis a l’interieur ; un pot sur la meme couleur ne change rien ; un pot sur un contour le recolore.',
      actions: [
        forme('carre', [10, 10], [90, 90], { plein: false, couleur: 1 }),
        remplir(50, 50, 4),
        forme('rond', [110, 10], [190, 90], { plein: false, couleur: 11 }),
        remplir(150, 50, 7),
        forme('triangle', [210, 10], [290, 90], { plein: false, couleur: 8 }),
        remplir(230, 30, 6),
        remplir(230, 30, 6),
        remplir(10, 10, 12),
        remplir(300, 200, 3),
      ],
    },
    {
      nom: 'remplir-serpentin',
      description:
        'Un couloir en serpentin (murs de traits) que le pot de peinture parcourt en entier.',
      actions: [
        ...[30, 60, 90, 120, 150, 180].map((y, k) =>
          k % 2 === 0
            ? traitDe(k + 1, 1, 0, [0, y], [LARGEUR - 41, y])
            : traitDe(k + 1, 1, 0, [40, y], [LARGEUR - 1, y]),
        ),
        remplir(5, 5, 5),
      ],
    },
    {
      nom: 'remplir-zone-etroite',
      description:
        'Un cadre barre de deux diagonales fines : le pot de peinture ne passe pas d’un triangle a l’autre (4 voisins seulement), puis il recolore la croix.',
      actions: [
        forme('carre', [10, 10], [60, 60], { plein: false, epaisseur: 0, couleur: 1 }),
        traitDe(1, 1, 0, [10, 10], [60, 60]),
        traitDe(2, 1, 0, [60, 10], [10, 60]),
        remplir(35, 14, 4),
        remplir(14, 35, 11),
        remplir(35, 56, 8),
        remplir(56, 35, 12),
        remplir(35, 35, 6),
      ],
    },
    {
      nom: 'annuler-un-dessin',
      description:
        'Dessiner trois choses puis annuler la derniere : la grille est celle des deux premieres.',
      actions: [
        forme('carre', [20, 20], [100, 100], { couleur: 4 }),
        forme('rond', [120, 20], [200, 100], { couleur: 11 }),
        traitDe(1, 8, 2, [20, 200], [300, 150]),
        annuler,
      ],
    },
    {
      nom: 'annuler-un-remplissage',
      description: 'Remplir l’interieur d’un contour puis annuler le remplissage.',
      actions: [
        forme('carre', [30, 30], [130, 130], { plein: false, couleur: 1 }),
        remplir(80, 80, 4),
        annuler,
      ],
    },
    {
      nom: 'annuler-sous-un-remplissage',
      description:
        'Annuler la forme qui fermait la zone : le remplissage d’apres est refait sans elle, comme un rejeu depuis le debut.',
      actions: [
        forme('carre', [30, 30], [130, 130], { plein: false, couleur: 1 }),
        remplir(80, 80, 4),
        forme('rond', [150, 30], [250, 130], { couleur: 11 }),
        annuler,
      ],
    },
    {
      nom: 'annuler-jusqu-au-vide',
      description: 'Autant d’annulations que de dessins (et une de trop) : la feuille est vierge.',
      actions: [
        traitDe(1, 4, 1, [10, 10], [100, 100]),
        forme('triangle', [50, 50], [150, 150], { couleur: 8 }),
        remplir(200, 20, 6),
        annuler,
        annuler,
        annuler,
        annuler,
      ],
    },
    {
      nom: 'annuler-un-trait-par-morceaux',
      description: 'Annuler enleve le trait entier, tous ses morceaux a la fois.',
      actions: [
        forme('carre', [200, 20], [260, 80], { couleur: 5 }),
        trait(
          [
            [10, 10],
            [60, 60],
          ],
          { id: 3, couleur: 1, epaisseur: 1, fin: false },
        ),
        trait([[120, 30]], { id: 3, couleur: 1, epaisseur: 1, fin: false }),
        trait([[160, 150]], { id: 3, couleur: 1, epaisseur: 1, fin: true }),
        annuler,
      ],
    },
    {
      nom: 'actions-illegales-ignorees',
      description:
        'Des actions mal formees ou hors grille se melangent aux bonnes : le moteur les ignore, rien ne change.',
      actions: [
        forme('carre', [10, 10], [50, 50], { couleur: 4 }),
        { op: 'remplir', x: 320, y: 10, couleur: 2 } as unknown as Action,
        { op: 'remplir', x: 10, y: -1, couleur: 2 } as unknown as Action,
        { op: 'remplir', x: 10.5, y: 10, couleur: 2 } as unknown as Action,
        { op: 'remplir', x: 20, y: 20, couleur: 16 } as unknown as Action,
        {
          op: 'forme',
          forme: 'etoile',
          x0: 1,
          y0: 1,
          x1: 9,
          y1: 9,
          couleur: 1,
          epaisseur: 0,
          plein: true,
        } as unknown as Action,
        trait(
          [
            [5, 5],
            [400, 5],
          ],
          { couleur: 1 },
        ),
        trait([[5, 5]], { epaisseur: 4 }),
        {
          op: 'trait',
          id: 9,
          couleur: 1,
          epaisseur: 0,
          points: [],
          fin: true,
        } as unknown as Action,
        { op: 'gommer' } as unknown as Action,
        forme('rond', [100, 100], [140, 140], { couleur: 11 }),
      ],
    },
  ]
}

/** Un dessin de 400 actions tire au hasard (graine fixe) : traits, formes, remplissages et annulations. */
function dessinAleatoire(): Definition {
  const hasard = aleatoire(2026)
  const actions: Action[] = []
  const point = (): Point => [hasard(LARGEUR), hasard(HAUTEUR)]
  for (let k = 0; k < 400; k++) {
    const choix = hasard(20)
    const couleur = 1 + hasard(15)
    if (choix < 10) {
      const [x, y] = point()
      const points = Array.from({ length: 1 + hasard(12) }, (_, i): Point => [
        Math.min(LARGEUR - 1, x + i * (1 + hasard(12))),
        Math.min(HAUTEUR - 1, Math.max(0, y + hasard(31) - 15)),
      ])
      const coupe = 1 + hasard(points.length)
      actions.push(
        trait(points.slice(0, coupe), {
          id: k,
          couleur,
          epaisseur: hasard(4),
          fin: coupe === points.length,
        }),
      )
      if (coupe < points.length)
        actions.push(
          trait(points.slice(coupe), { id: k, couleur, epaisseur: hasard(4), fin: true }),
        )
    } else if (choix < 15) {
      actions.push(
        forme(FORMES[hasard(3)] as Forme, point(), point(), {
          couleur,
          epaisseur: hasard(4),
          plein: hasard(2) === 0,
        }),
      )
    } else if (choix < 18) {
      actions.push(remplir(hasard(LARGEUR), hasard(HAUTEUR), hasard(16)))
    } else {
      actions.push(annuler)
    }
  }
  return {
    nom: 'dessin-aleatoire-400-actions',
    description:
      'Environ 400 actions tirees au hasard (graine 2026) : traits envoyes par morceaux, formes, pots de peinture et annulations.',
    actions,
  }
}

/** Un dessin « d’enfant » : une maison, un soleil, de l’herbe, remplis. */
function maison(): Definition {
  return {
    nom: 'dessin-maison',
    description:
      'Une maison : mur, toit, porte, fenetre, un soleil et de l’herbe, avec des pots de peinture.',
    actions: [
      remplir(0, 0, 10),
      forme('carre', [80, 100], [200, 200], { plein: false, epaisseur: 1, couleur: 1 }),
      remplir(120, 150, 15),
      forme('triangle', [140, 40], [80, 100], { plein: false, epaisseur: 1, couleur: 4 }),
      forme('triangle', [140, 40], [200, 100], { plein: false, epaisseur: 1, couleur: 4 }),
      remplir(140, 85, 14),
      forme('carre', [130, 150], [160, 200], { plein: true, couleur: 14 }),
      forme('carre', [95, 115], [120, 140], { plein: false, epaisseur: 0, couleur: 11 }),
      remplir(105, 125, 10),
      forme('rond', [240, 20], [290, 70], { plein: true, couleur: 6 }),
      trait(
        [
          [0, 215],
          [60, 205],
          [120, 218],
          [200, 206],
          [260, 216],
          [319, 207],
        ],
        { id: 1, couleur: 8, epaisseur: 3 },
      ),
      remplir(10, 235, 7),
    ],
  }
}

function toutes(): Definition[] {
  return [...aLaMain(), maison(), dessinAleatoire()]
}

interface VecteurFichier extends Definition {
  readonly empreinte: string
  readonly casesColorees: number
}
interface Fichier {
  readonly vecteurs: readonly VecteurFichier[]
}

function ecrire(definitions: readonly Definition[]): void {
  const vecteurs = definitions.map((definition) => {
    const grille = rejouer(definition.actions)
    return [
      '    {',
      `      "nom": ${JSON.stringify(definition.nom)},`,
      `      "description": ${JSON.stringify(definition.description)},`,
      `      "empreinte": ${JSON.stringify(empreinteGrille(grille))},`,
      `      "casesColorees": ${casesColorees(grille)},`,
      '      "actions": [',
      definition.actions.map((action) => `        ${JSON.stringify(action)}`).join(',\n'),
      '      ]',
      '    }',
    ].join('\n')
  })
  const texte = [
    '{',
    '  "version": 1,',
    '  "description": "Vecteurs d\'essai du moteur de dessin (docs/dessin.md). Rejouer `actions` depuis une feuille vierge, puis comparer l\'empreinte : SHA-256 des 76800 octets de la grille (un octet par case, indice de palette 0 a 15, ligne par ligne de haut en bas), en hexadecimal minuscule. `casesColorees` : nombre de cases differentes du fond (aide au diagnostic). FICHIER GENERE par `make dessin-vecteurs` : ne pas le modifier a la main.",',
    `  "grille": { "largeur": ${LARGEUR}, "hauteur": ${HAUTEUR} },`,
    '  "vecteurs": [',
    vecteurs.join(',\n'),
    '  ]',
    '}',
    '',
  ].join('\n')
  writeFileSync(FICHIER, texte)
}

if (process.env.REGENERER_VECTEURS === '1') ecrire(toutes())

const fichier = JSON.parse(readFileSync(FICHIER, 'utf8')) as Fichier

describe('vecteurs d’essai (docs/dessin-vecteurs.json)', () => {
  it('le fichier contient exactement les vecteurs definis ici (sinon : make dessin-vecteurs)', () => {
    const definies = toutes()
    expect(fichier.vecteurs.map((v) => v.nom)).toEqual(definies.map((d) => d.nom))
    for (const definition of definies) {
      const vecteur = fichier.vecteurs.find((v) => v.nom === definition.nom)
      expect(vecteur?.description).toBe(definition.description)
      expect(vecteur?.actions).toEqual(JSON.parse(JSON.stringify(definition.actions)))
    }
  })

  it('les noms sont uniques et chaque vecteur a une empreinte de 64 caracteres hexadecimaux', () => {
    const noms = fichier.vecteurs.map((v) => v.nom)
    expect(new Set(noms).size).toBe(noms.length)
    for (const vecteur of fichier.vecteurs) expect(vecteur.empreinte).toMatch(/^[0-9a-f]{64}$/)
  })

  it.each(fichier.vecteurs.map((v) => [v.nom, v] as const))(
    '%s : meme empreinte',
    (_nom, vecteur) => {
      const grille = rejouer(vecteur.actions)
      expect(empreinteGrille(grille)).toBe(vecteur.empreinte)
      expect(casesColorees(grille)).toBe(vecteur.casesColorees)
    },
  )

  it('couvre chaque outil : trait, trois formes, pot de peinture et annuler', () => {
    const operations = new Set(
      fichier.vecteurs
        .flatMap((v) => v.actions.map((a) => a.op))
        .filter((op) => (op as string) !== 'gommer'),
    )
    expect(operations).toEqual(new Set(['trait', 'forme', 'remplir', 'annuler']))
    const formes = new Set(
      fichier.vecteurs.flatMap((v) =>
        v.actions.flatMap((a) => (a.op === 'forme' && FORMES.includes(a.forme) ? [a.forme] : [])),
      ),
    )
    expect(formes).toEqual(new Set(FORMES))
  })

  it('l’annulation jusqu’au vide redonne l’empreinte de la feuille vierge', () => {
    const vide = fichier.vecteurs.find((v) => v.nom === 'annuler-jusqu-au-vide')
    expect(vide?.casesColorees).toBe(0)
    expect(vide?.empreinte).toBe(empreinteGrille(new Uint8Array(LARGEUR * HAUTEUR)))
  })
})
