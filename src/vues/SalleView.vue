<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { ErreurApi } from '../api/erreurs'
import ChoixSalle from '../composants/ChoixSalle.vue'
import EcranSalle from '../composants/EcranSalle.vue'
import ErreurSalle from '../composants/ErreurSalle.vue'
import CodeSalle from '../composants/CodeSalle.vue'
import PseudoFormulaire from '../composants/PseudoFormulaire.vue'
import { annoncesDeDifference } from '../fonctionnalites/salle/annonces'
import { messageDeSalle } from '../fonctionnalites/salle/message'
import {
  oublierSalle,
  useCreerSalleMutation,
  useQuitterSalleMutation,
  useSalleRequete,
} from '../fonctionnalites/salle/requetes'
import { useArrivee } from '../fonctionnalites/salle/useArrivee'
import { optionsMoi } from '../fonctionnalites/session/requetes'
import { t } from '../i18n'

// Une salle, par son adresse `/salle/<code>` : on arrive (par un lien, un code tape ou un rafraichissement), on voit qui est la.
const route = useRoute()
const router = useRouter()
const client = useQueryClient()

const code = computed(() => String(route.params.code ?? '').toUpperCase())
const { etat, occupe, arriver, rejoindre } = useArrivee(code)
const quitte = ref(false)
const salleQuery = useSalleRequete(code, () => etat.value.nom === 'salle' && !quitte.value)
const salle = computed(() => salleQuery.data.value ?? null)

const quitterMutation = useQuitterSalleMutation()
const creation = useCreerSalleMutation()
const erreurQuitter = ref<unknown>(null)
const erreurCreation = ref<unknown>(null)
const annonces = ref<string[]>([])

const lectureEnPanne = computed(() => salleQuery.error.value !== null)

// Les arrivees et departs sont annonces par la zone `aria-live` de l'ecran (jamais a la premiere lecture).
watch(
  () => salleQuery.data.value,
  (apres, avant) => {
    if (!apres) return
    const nouvelles = annoncesDeDifference(avant?.joueurs ?? null, apres.joueurs)
    if (nouvelles.length > 0) annonces.value = nouvelles
  },
)

// Une adresse en minuscules est ramenee en majuscules (`/salle/k7m2qx` -> `/salle/K7M2QX`).
function normaliserAdresse() {
  if (route.params.code !== code.value) void router.replace({ path: `/salle/${code.value}` })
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

// Perte de place pendant la lecture reguliere : salle fermee (404), ou plus membre (403).
watch(
  () => salleQuery.error.value,
  async (erreur) => {
    if (!(erreur instanceof ErreurApi) || etat.value.nom !== 'salle') return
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
        client.setQueryData(['salle', code.value], courante)
      } else {
        etat.value = { nom: 'erreur', erreur }
      }
    }
  },
)

async function quitter() {
  erreurQuitter.value = null
  try {
    await quitterMutation.mutateAsync(code.value)
  } catch (erreur) {
    // Le joueur reste dans sa salle, avec « Reessayer ».
    erreurQuitter.value = erreur
    return
  }
  quitte.value = true
  messageDeSalle.value = null
  // `moi` sans salle AVANT de naviguer : sinon la garde renverrait le joueur dans la salle.
  oublierSalle(client, code.value)
  await router.replace('/')
}

async function creerSalle() {
  erreurCreation.value = null
  try {
    const nouvelle = await creation.mutateAsync()
    await router.replace({ path: `/salle/${nouvelle.code}` })
  } catch (erreur) {
    erreurCreation.value = erreur
  }
}

function resterDansMaSalle(salleActuelle: string) {
  void router.replace({ path: `/salle/${salleActuelle}` })
}
</script>

<template>
  <template v-if="quitte" />

  <EcranSalle
    v-else-if="etat.nom === 'salle' && salle"
    :salle="salle"
    :annonces="annonces"
    :message="messageDeSalle"
    :lecture-en-panne="lectureEnPanne"
    :erreur-quitter="erreurQuitter"
    :quitter-en-cours="quitterMutation.isPending.value"
    @quitter="quitter"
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
