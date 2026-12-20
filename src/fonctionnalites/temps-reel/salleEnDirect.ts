import type { Salle } from '../../api/types'
import type { EvenementSalle } from './protocole'

/**
 * PURE : la salle apres un evenement du journal. Rejoue exactement ce que dit le serveur, sans rien deduire (qui est hote, qui
 * est present : le serveur le dit). Un membre est reconnu par son identifiant PUBLIC. Idempotent : une arrivee d'un membre deja la
 * ne change rien. `moiParti` est vrai quand le partant est ce joueur (il a quitte la salle depuis un autre onglet).
 */
export function appliquerEvenement(
  salle: Salle,
  seq: number,
  evenement: EvenementSalle,
): { salle: Salle; moiParti: boolean } {
  let joueurs = salle.joueurs
  let partie = salle.partie
  let moiParti = false

  switch (evenement.nom) {
    case 'membre.arrive':
      if (!joueurs.some((joueur) => joueur.id === evenement.membre.id))
        joueurs = [...joueurs, { ...evenement.membre, estMoi: false }]
      break
    case 'membre.parti':
      moiParti = joueurs.some((joueur) => joueur.id === evenement.membreId && joueur.estMoi)
      joueurs = joueurs
        .filter((joueur) => joueur.id !== evenement.membreId)
        .map((joueur) =>
          joueur.id === evenement.nouvelHoteId ? { ...joueur, estHote: true } : joueur,
        )
      break
    case 'membre.renomme':
      joueurs = joueurs.map((joueur) =>
        joueur.id === evenement.membreId ? { ...joueur, pseudo: evenement.pseudo } : joueur,
      )
      break
    case 'partie.lancee':
      partie = { jeu: evenement.jeu, id: evenement.partieId }
      break
    case 'partie.terminee':
      // Une fin qui ne concerne pas la partie courante (rejeu en retard) ne la touche pas
      if (partie?.id === evenement.partieId) partie = null
      break
  }
  return { salle: { ...salle, seq, joueurs, partie }, moiParti }
}
