<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'

import { ErreurApi } from '../api/erreurs'
import type { Salle } from '../api/types'
import ChoixSalle from '../composants/ChoixSalle.vue'
import EcranJeu from '../composants/EcranJeu.vue'
import EcranSalle from '../composants/EcranSalle.vue'
import ErreurSalle from '../composants/ErreurSalle.vue'
import CodeSalle from '../composants/CodeSalle.vue'
import PseudoFormulaire from '../composants/PseudoFormulaire.vue'
import { nomDuJeu, suisHote } from '../fonctionnalites/jeu/lancement'
import { useJeuxRequete, useLancerPartieMutation } from '../fonctionnalites/jeu/requetes'
import { useEcranDeJeu } from '../fonctionnalites/jeu/useEcranDeJeu'
import { annoncesDeDifference } from '../fonctionnalites/salle/annonces'
import { messageDeSalle } from '../fonctionnalites/salle/message'
import {
  clesSalle,
  oublierSalle,
  useCreerSalleMutation,
  useQuitterSalleMutation,
  useSalleRequete,
} from '../fonctionnalites/salle/requetes'
import { useArrivee } from '../fonctionnalites/salle/useArrivee'
import { optionsMoi } from '../fonctionnalites/session/requetes'
import { useSalleDirecteStore } from '../fonctionnalites/temps-reel/salleDirecte'
import { t } from '../i18n'

// Une salle, par son adresse `/salle/<code>` : on arrive (par un lien, un code tape ou un rafraichissement), on voit qui est la.
const route = useRoute()
const router = useRouter()
const client = useQueryClient()

const code = computed(() => String(route.params.code ?? '').toUpperCase())
const { etat, occupe, arriver, rejoindre } = useArrivee(code)
const quitte = ref(false)
// Le direct (WebSocket) est la source de la salle des qu'il a un etat ; la lecture reguliere ne sert que de repli : elle
// s'arrete quand on est en direct, reprend (et alimente le direct) des qu'on ne l'est plus.
const direct = useSalleDirecteStore()
const salleQuery = useSalleRequete(
  code,
  () => etat.value.nom === 'salle' && !quitte.value && !direct.enDirect,
)
const salleDirecte = computed(() => (direct.code === code.value ? direct.salle : null))
const salle = computed(() => salleDirecte.value ?? salleQuery.data.value ?? null)

const quitterMutation = useQuitterSalleMutation()
const creation = useCreerSalleMutation()
const erreurQuitter = ref<unknown>(null)
const erreurCreation = ref<unknown>(null)
const annonces = ref<string[]>([])

// Quand le direct suit la salle, c'est sa reconnexion qu'on montre, pas une lecture reguliere qui ne tourne plus.
const lectureEnPanne = computed(() => salleQuery.error.value !== null && !direct.actif)

// Le direct suit la salle des que le joueur y est installe, et la rend quand il n'y est plus (erreur, choix, depart). Pendant
// une nouvelle arrivee (« chargement », en revenant du jeu par exemple) il continue : son etat est plus recent que le cache.
watch(
  () => (quitte.value ? 'absent' : etat.value.nom === 'chargement' ? 'arrivee' : etat.value.nom),
  (statut) => {
    if (statut === 'salle')
      direct.suivre(code.value, client.getQueryData<Salle>(clesSalle.detail(code.value)) ?? null)
    else if (statut !== 'arrivee') direct.arreter()
  },
  { immediate: true },
)
// Une lecture reguliere (ou la reponse d'un changement de pseudo) plus recente que le direct le rattrape.
watch(
  () => salleQuery.data.value,
  (lue) => {
    if (lue) direct.integrerLecture(lue)
  },
)
// Les arrivees et departs sont annonces par la zone `aria-live` de l'ecran (jamais a la premiere lecture).
watch(salle, (apres, avant) => {
  if (!apres) return
  const nouvelles = annoncesDeDifference(avant?.joueurs ?? null, apres.joueurs)
  if (nouvelles.length > 0) annonces.value = nouvelles
})
// La salle et son ecran de jeu (`/salle/<code>/jeu`) sont UNE page : la connexion en direct reste la meme de l'un a l'autre.
const surEcranDeJeu = computed(() => route.params.ecran === 'jeu')
function aller(ecran: 'salle' | 'jeu', maniere: 'push' | 'replace') {
  void router[maniere]({
    name: 'salle',
    params: ecran === 'jeu' ? { code: code.value, ecran: 'jeu' } : { code: code.value },
  })
}
// Qui voit quoi autour d'une partie : arrivee tardive, rechargement, partie lancee ou finie sous les yeux (useEcranDeJeu).
const { ecran, jeuTermine } = useEcranDeJeu({
  salle,
  pret: computed(() => etat.value.nom === 'salle' && !quitte.value),
  surEcranDeJeu,
  aller,
})
// La partie se suit sur l'ecran de jeu (`game.join`, et a chaque reprise), pas dans la salle (`game.leave`). Quand elle finit
// sous nos yeux la salle est libre : on ne la suit plus, mais sa derniere vue (le classement) reste a l'ecran.
watch(
  () => [ecran.value, salle.value?.partie?.id ?? null, direct.code === code.value] as const,
  ([cible, partieId, suivie]) => {
    if (!suivie) return
    if (cible === 'jeu' && partieId !== null) direct.suivrePartie(partieId)
    else if (cible === 'fin') direct.figerPartie()
    else direct.quitterPartie()
  },
  { immediate: true, flush: 'post' },
)
// Le catalogue des jeux et le lancement d'une partie (reserve a l'hote : le back reste juge).
const jeuxRequete = useJeuxRequete(() => etat.value.nom === 'salle' && !quitte.value)
const lancement = useLancerPartieMutation()
const erreurLancement = ref<unknown>(null)
const jeuAffiche = computed(() => salle.value?.partie?.jeu ?? jeuTermine.value ?? '')
async function lancer(jeu: string) {
  erreurLancement.value = null
  try {
    await lancement.mutateAsync({ code: code.value, jeu })
  } catch (erreur) {
    erreurLancement.value = erreur
  }
}
function changerEcran(cible: 'salle' | 'jeu') {
  erreurLancement.value = null
  aller(cible, 'push')
}

// La salle est suivie tant qu'on est sur sa page ; ailleurs, la connexion est rendue.
onBeforeRouteLeave(() => {
  direct.arreter()
})

// Une adresse en minuscules est ramenee en majuscules (`/salle/k7m2qx` -> `/salle/K7M2QX`).
function normaliserAdresse() {
  if (route.params.code !== code.value)
    void router.replace({ path: `/salle/${code.value}${surEcranDeJeu.value ? '/jeu' : ''}` })
}

watch(code, () => {
  quitte.value = false
  annonces.value = []
  erreurCreation.value = null
  void arriver()
})
onMounted(() => {
  normaliserAdresse()
  void arriver()
})
onBeforeUnmount(() => {
  if (!quitte.value) messageDeSalle.value = null
})

// Perte de place, dite par la lecture reguliere (404, 403) ou par le direct (SALLE_INTROUVABLE, PAS_DANS_LA_SALLE) :
// salle fermee, ou plus membre. Meme traitement des deux cotes.
async function surPerte(erreur: ErreurApi) {
  if (etat.value.nom !== 'salle') return
  if (erreur.code === 'SALLE_INTROUVABLE') {
    etat.value = { nom: 'erreur', erreur }
    // On nettoie notre cote (le back oublie la salle) sans se soucier de la reponse.
    await quitterMutation.mutateAsync(code.value).catch(() => undefined)
    oublierSalle(client, code.value)
  } else if (erreur.code === 'PAS_DANS_LA_SALLE') {
    const moi = await client.fetchQuery({ ...optionsMoi(), staleTime: 0 }).catch(() => null)
    const courante = moi?.salleCourante ?? null
    if (courante !== null && courante.code !== code.value) {
      messageDeSalle.value = t('salle.deplace', { code: courante.code })
      await router.replace({ path: `/salle/${courante.code}` })
    } else if (courante !== null) {
      client.setQueryData(clesSalle.detail(code.value), courante)
    } else {
      etat.value = { nom: 'erreur', erreur }
    }
  }
}
watch(
  () => salleQuery.error.value,
  (erreur) => {
    if (erreur instanceof ErreurApi) void surPerte(erreur)
  },
)
watch(
  () => direct.perte,
  (perte) => {
    if (perte !== null)
      void surPerte(new ErreurApi(perte, perte === 'SALLE_INTROUVABLE' ? 404 : 403))
  },
)

/** On n'est plus dans la salle (quitte ici, ou depuis un autre onglet) : `moi` sans salle AVANT de naviguer, sinon la garde nous y ramene. */
async function sortir() {
  quitte.value = true
  messageDeSalle.value = null
  direct.arreter()
  oublierSalle(client, code.value)
  await router.replace('/')
}

async function quitter() {
  erreurQuitter.value = null
  try {
    await quitterMutation.mutateAsync(code.value)
  } catch (erreur) {
    // Le joueur reste dans sa salle, avec « Reessayer ».
    erreurQuitter.value = erreur
    return
  }
  await sortir()
}
// Parti depuis un autre onglet : le direct l'apprend, on le ramene a l'accueil.
watch(
  () => direct.parti,
  (parti) => {
    if (parti && !quitte.value) void sortir()
  },
)

async function creerSalle() {
  erreurCreation.value = null
  try {
    const nouvelle = await creation.mutateAsync()
    await router.replace({ path: `/salle/${nouvelle.code}` })
  } catch (erreur) {
    erreurCreation.value = erreur
  }
}

function rechargerLaPage() {
  globalThis.location.reload()
}

function resterDansMaSalle(salleActuelle: string) {
  void router.replace({ path: `/salle/${salleActuelle}` })
}
</script>

<template>
  <template v-if="quitte" />

  <EcranJeu
    v-else-if="etat.nom === 'salle' && salle && ecran !== 'salle'"
    :nom="nomDuJeu(jeuxRequete.data.value, jeuAffiche)"
    :jeu="jeuxRequete.data.value?.find((jeu) => jeu.id === jeuAffiche)"
    :fin="ecran === 'fin'"
    :hote="suisHote(salle)"
    :joueurs="salle.joueurs"
    :partie="direct.partie"
    :reconnexion="direct.bandeauReconnexion"
    :erreur="erreurLancement"
    :occupe="lancement.isPending.value"
    @rejouer="jeuTermine !== null && lancer(jeuTermine)"
    @retour="changerEcran('salle')"
    @choisir="direct.choisirMot($event)"
    @deviner="direct.deviner($event)"
    @dessiner="direct.dessiner($event)"
  />

  <EcranSalle
    v-else-if="etat.nom === 'salle' && salle"
    :salle="salle"
    :annonces="annonces"
    :message="messageDeSalle"
    :lecture-en-panne="lectureEnPanne"
    :presents="direct.presents"
    :reconnexion="direct.bandeauReconnexion"
    :raison-abandon="direct.raisonAbandon"
    :erreur-quitter="erreurQuitter"
    :quitter-en-cours="quitterMutation.isPending.value"
    :jeux="jeuxRequete.data.value"
    :erreur-jeux="jeuxRequete.error.value"
    :erreur-lancement="erreurLancement"
    :lancement-en-cours="lancement.isPending.value"
    @lancer="lancer"
    @entrer="changerEcran('jeu')"
    @recharger-jeux="jeuxRequete.refetch()"
    @quitter="quitter"
    @relancer="direct.relancer()"
    @recharger="rechargerLaPage()"
  />

  <ChoixSalle
    v-else-if="etat.nom === 'choix'"
    :code="code"
    :salle-actuelle="etat.salleActuelle"
    :occupe="occupe"
    @rejoindre="rejoindre()"
    @rester="resterDansMaSalle(etat.salleActuelle)"
  />

  <main
    v-else-if="etat.nom === 'pseudoPris'"
    class="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 py-6"
  >
    <h1 class="text-3xl font-bold">{{ t('pseudo.titre') }}</h1>
    <p class="text-doux">{{ t('pseudo.invite', { code }) }}</p>
    <PseudoFormulaire
      pseudo-initial=""
      :etiquette-bouton="t('pseudo.rejoindre')"
      :occupe="occupe"
      :erreur="etat.erreur"
      focaliser
      @valider="rejoindre($event)"
    />
  </main>

  <ErreurSalle
    v-else-if="etat.nom === 'erreur'"
    :erreur="etat.erreur"
    :erreur-creation="erreurCreation"
    :code-salle="code"
    :occupe="creation.isPending.value"
    @reessayer="arriver()"
    @creer="creerSalle"
    @accueil="router.replace('/')"
  />

  <main
    v-else
    class="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-5 py-6"
  >
    <CodeSalle :code="code" />
    <p role="status" class="text-center text-lg text-doux">{{ t('salle.arrivee') }}</p>
  </main>
</template>
