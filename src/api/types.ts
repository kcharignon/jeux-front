// Types du contrat : alias lisibles des schemas GENERES (src/api/schema.d.ts, jamais ecrit a la main, ADR 0002).
// Le moindre champ retire ou renomme dans le contrat fait echouer la compilation de ce qui l'utilise.
import type { components } from './schema'

export type Salle = components['schemas']['Salle']
export type JoueurDansSalle = components['schemas']['JoueurDansSalle']
export type JoueurCree = components['schemas']['JoueurCree']
export type Moi = components['schemas']['Moi']
export type CodeErreur = components['schemas']['CodeErreur']
