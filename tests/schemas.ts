// Les schemas FIGES du back (api/contract.json pour le REST, api/realtime/schemas pour le WebSocket), compiles une fois, pour
// que les tests verifient ce que le front lit ET ce que ses faux serveurs rendent : un faux qui s'ecarte du contrat se voit.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import Ajv2020 from 'ajv/dist/2020'
import addFormats from 'ajv-formats'

const RACINE = resolve(process.cwd(), 'api')
const BASE_TEMPS_REEL = 'https://soiree-jeux.kantin.eu/schemas/realtime/v1/'
const ID_CONTRAT = 'https://contrat.test/openapi.json'

const ajv = new Ajv2020({ strict: false, allErrors: true })
addFormats(ajv)

/** Tous les fichiers .json d'un dossier, sous-dossiers compris (les jeux ont les leurs : schemas/games/{jeu}/). */
function fichiersJson(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((entree) =>
    entree.isDirectory()
      ? fichiersJson(join(dossier, entree.name))
      : entree.name.endsWith('.json')
        ? [join(dossier, entree.name)]
        : [],
  )
}
for (const fichier of fichiersJson(join(RACINE, 'realtime', 'schemas')))
  ajv.addSchema(JSON.parse(readFileSync(fichier, 'utf8')) as object)
/**
 * Le contrat est en OpenAPI 3.0 : « une salle ou null » s'y ecrit `{ type: object, nullable: true, allOf: [{ $ref }] }`, que
 * JSON Schema lit comme « un objet, toujours ». On le reecrit en « null ou la reference » pour que `null` passe, comme chez le back.
 */
function lireNullables(valeur: unknown): unknown {
  if (Array.isArray(valeur)) return valeur.map(lireNullables)
  if (typeof valeur !== 'object' || valeur === null) return valeur
  const objet = valeur as Record<string, unknown>
  const { nullable, allOf, type: _type, ...reste } = objet
  if (nullable === true && Array.isArray(allOf) && allOf.length === 1)
    return {
      ...(lireNullables(reste) as object),
      anyOf: [{ type: 'null' }, lireNullables(allOf[0])],
    }
  return Object.fromEntries(Object.entries(objet).map(([cle, v]) => [cle, lireNullables(v)]))
}
ajv.addSchema({
  ...(lireNullables(JSON.parse(readFileSync(join(RACINE, 'contract.json'), 'utf8'))) as object),
  $id: ID_CONTRAT,
})

export interface Validateur {
  (donnees: unknown): boolean
  errors?: unknown
}

function valider(reference: string): Validateur {
  const compile = ajv.getSchema(reference) ?? ajv.compile({ $ref: reference })
  return compile as Validateur
}

/** Le schema d'un message du protocole temps reel (`hello`, `room.event`, …). */
export function schemaTempsReel(type: string): Validateur {
  return valider(`${BASE_TEMPS_REEL}${type}.json`)
}

/** Un schema de `components.schemas` du contrat REST (`Salle`, `Moi`, `TicketRealtime`, …). */
export function schemaContrat(nom: string): Validateur {
  return valider(`${ID_CONTRAT}#/components/schemas/${nom}`)
}

/** Pourquoi une donnee est refusee (pour un message de test lisible). */
export function raisons(validateur: Validateur): string {
  return JSON.stringify(validateur.errors ?? null)
}
