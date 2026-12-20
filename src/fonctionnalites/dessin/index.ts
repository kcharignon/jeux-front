// Moteur de dessin deterministe : la porte d'entree du module (docs/dessin.md).
export { sha256, empreinteGrille } from './empreinte'
export {
  NOMS_COULEURS,
  PALETTES,
  grilleEnImageData,
  grilleEnPixels,
  remplirPixels,
  teinteSur,
  type Theme,
} from './palette'
export { apercuAction } from './apercu'
export { Geste, versCase, type OutilDessin, type Reglage } from './geste'
export { Dessin, rejouer } from './rejouer'
export {
  actionValide,
  COULEUR_FOND,
  EPAISSEURS,
  FORMES,
  HAUTEUR,
  LARGEUR,
  NOMBRE_COULEURS,
  type Action,
  type ActionAnnuler,
  type ActionForme,
  type ActionRemplir,
  type ActionTrait,
  type Forme,
  type Grille,
  type Point,
} from './types'
