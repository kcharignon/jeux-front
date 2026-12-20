<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import type { Salle } from '../api/types'
import { heureDeFermeture } from '../fonctionnalites/salle/heure'
import {
  copierCode,
  copierLien,
  inviter,
  lienInvitation,
} from '../fonctionnalites/salle/invitation'
import { t } from '../i18n'
import BoutonCopierCode from './BoutonCopierCode.vue'
import CodeSalle from './CodeSalle.vue'
import DialogueChangerPseudo from './DialogueChangerPseudo.vue'
import FondDecor from './FondDecor.vue'
import ListeJoueurs from './ListeJoueurs.vue'
import PanneauErreur from './PanneauErreur.vue'
import UiBouton from './UiBouton.vue'
import UiChamp from './UiChamp.vue'
import UiDialogue from './UiDialogue.vue'
import UiIllustration from './UiIllustration.vue'

// La salle : le code en grand, qui est la, inviter, quitter. Aucune regle de salle ici (capacite, hote, expiration :
// tout vient du back). « Pleine » n'est pas `joueurs.length >= capacite`, c'est la reponse 409 de `rejoindre`.
const props = defineProps<{
  salle: Salle
  /** Phrases a annoncer (arrivee et depart d'un joueur), lues poliment par un lecteur d'ecran. */
  annonces: readonly string[]
  /** Mot en haut de la salle (ex. « Tu es maintenant dans la salle X »). */
  message: string | null
  /** La lecture reguliere ne passe plus : la liste affichee peut etre en retard. */
  lectureEnPanne: boolean
  /** Erreur du dernier « Quitter » : le joueur reste dans la salle. */
  erreurQuitter: unknown
  quitterEnCours: boolean
}>()
const emit = defineEmits<{ quitter: [] }>()

const titre = ref<InstanceType<typeof CodeSalle> | null>(null)
const confirmation = ref(false)
const renommage = ref(false)
// Phrase brievement annoncee (« Lien copie », « Code copie », « Pseudo change ») ; elle disparait seule.
const info = ref<string | null>(null)
// L'icone du bouton « Copier le code » devient une coche pendant la meme duree.
const codeCopie = ref(false)
// Texte que le presse-papiers a refuse : montre dans un champ qui se selectionne, a copier a la main.
const aMain = ref<{ valeur: string; etiquette: string; aide: string } | null>(null)
let minuteurInfo: ReturnType<typeof setTimeout> | undefined

const seul = computed(() => props.salle.joueurs.length <= 1)
const compte = computed(() =>
  props.salle.joueurs.length === 1
    ? t('salle.unJoueur', { max: props.salle.capacite })
    : t('salle.plusieursJoueurs', { n: props.salle.joueurs.length, max: props.salle.capacite }),
)
const heure = computed(() => heureDeFermeture(props.salle.expireLe))
const statut = computed(() => info.value ?? props.annonces.join(' '))
// Son propre pseudo dans cette salle (il peut differer de celui du joueur apres une correction a l'arrivee).
const monPseudo = computed(() => props.salle.joueurs.find((joueur) => joueur.estMoi)?.pseudo ?? '')

function montrerInfo(texte: string, coche = false) {
  info.value = texte
  codeCopie.value = coche
  clearTimeout(minuteurInfo)
  minuteurInfo = setTimeout(() => {
    info.value = null
    codeCopie.value = false
  }, 3000)
}
function montrerCopie() {
  aMain.value = null
  montrerInfo(t('salle.copie'))
}
const montrerLienAMain = () => {
  aMain.value = {
    valeur: lienInvitation(props.salle.code),
    etiquette: t('salle.lienEtiquette'),
    aide: t('salle.copierAMain'),
  }
}

async function inviterAmi() {
  const resultat = await inviter(props.salle.code)
  if (resultat === 'copie') montrerCopie()
  if (resultat === 'refuse') montrerLienAMain()
}

async function copier() {
  if (await copierLien(lienInvitation(props.salle.code))) montrerCopie()
  else montrerLienAMain()
}

async function copierLeCode() {
  if (await copierCode(props.salle.code)) {
    aMain.value = null
    montrerInfo(t('salle.codeCopie'), true)
  } else {
    aMain.value = {
      valeur: props.salle.code,
      etiquette: t('salle.codeEtiquette'),
      aide: t('salle.copierCodeAMain'),
    }
  }
}

function confirmerDepart() {
  confirmation.value = false
  emit('quitter')
}

onMounted(() => titre.value?.focaliser())
</script>

<template>
  <main class="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 py-6">
    <FondDecor v-if="!seul" />
    <CodeSalle ref="titre" :code="salle.code">
      <BoutonCopierCode :copie="codeCopie" @copier="copierLeCode" />
    </CodeSalle>
    <p v-if="message" class="text-center text-doux">{{ message }}</p>
    <p class="text-center text-lg font-bold">{{ compte }}</p>
    <ListeJoueurs :joueurs="salle.joueurs" @renommer="renommage = true" />
    <div v-if="seul" class="flex items-center justify-center gap-3">
      <UiIllustration nom="attente" class="w-24 shrink-0" />
      <p class="text-lg">{{ t('salle.seul') }}</p>
    </div>
    <p v-if="lectureEnPanne" class="text-center text-sm text-doux">
      {{ t('salle.lectureEnPanne') }}
    </p>
    <div class="flex flex-col gap-3">
      <UiBouton @click="inviterAmi">{{ t('salle.inviter') }}</UiBouton>
      <UiBouton variante="secondaire" @click="copier">{{ t('salle.copier') }}</UiBouton>
    </div>
    <p role="status" aria-live="polite" class="min-h-6 text-center text-sm text-doux">
      {{ statut }}
    </p>
    <div v-if="aMain" class="flex flex-col gap-1">
      <UiChamp
        :model-value="aMain.valeur"
        :etiquette="aMain.etiquette"
        :aide="aMain.aide"
        readonly
        @focus="($event.target as HTMLInputElement).select()"
      />
    </div>
    <p v-if="heure" class="text-center text-sm text-doux">
      {{ t('salle.ouverteJusqua', { heure }) }}
    </p>
    <PanneauErreur
      v-if="erreurQuitter"
      :erreur="erreurQuitter"
      :occupe="quitterEnCours"
      variante="secondaire"
      @reessayer="emit('quitter')"
    />
    <UiBouton variante="discret" :chargement="quitterEnCours" @click="confirmation = true">
      {{ t('salle.quitter') }}
    </UiBouton>
    <DialogueChangerPseudo
      :ouvert="renommage"
      :pseudo-actuel="monPseudo"
      @fermer="renommage = false"
      @change="montrerInfo(t('changerPseudo.fait'))"
    />
    <UiDialogue
      :ouvert="confirmation"
      :titre="t('salle.quitterQuestion')"
      @fermer="confirmation = false"
    >
      <UiBouton autofocus @click="confirmation = false">{{ t('salle.quitterRester') }}</UiBouton>
      <UiBouton variante="secondaire" @click="confirmerDepart">
        {{ t('salle.quitterConfirmer') }}
      </UiBouton>
    </UiDialogue>
  </main>
</template>
