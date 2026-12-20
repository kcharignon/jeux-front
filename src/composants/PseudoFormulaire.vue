<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'

import { ErreurApi } from '../api/erreurs'
import { normaliserPseudo, pseudoAcceptable } from '../fonctionnalites/session/pseudo'
import { t } from '../i18n'
import { texteErreur } from '../i18n/erreurs'
import { fr } from '../i18n/fr'
import PanneauErreur from './PanneauErreur.vue'
import UiBouton from './UiBouton.vue'
import UiChamp from './UiChamp.vue'

// Une decision, un champ, un bouton principal. Reutilise par l'ecran du pseudo et par la correction d'un pseudo pris (JF-005).
const props = defineProps<{
  /** Pseudo pre-rempli (dernier pseudo accepte). */
  pseudoInitial: string
  etiquetteBouton: string
  occupe: boolean
  /** Derniere erreur de l'appel : `PSEUDO_INVALIDE` se lit sous le champ, le reste dans un panneau. */
  erreur: unknown
  /** Met le curseur dans le champ a l'ouverture (correction d'un pseudo deja pris). */
  focaliser?: boolean
  /** `changement` : on change son pseudo dans une salle ou on est deja (le texte d'un pseudo pris n'invite pas a « entrer »). */
  contexte?: 'arrivee' | 'changement'
}>()
const emit = defineEmits<{ valider: [pseudo: string] }>()

const saisie = ref(props.pseudoInitial)
const refuseLocalement = ref(false)

watch(saisie, () => (refuseLocalement.value = false))

// Se lisent sous le champ : un pseudo refuse, ou deja pris dans la salle. Tout le reste est un panneau.
const CODES_DU_CHAMP = ['PSEUDO_INVALIDE', 'PSEUDO_DEJA_PRIS']
const erreurDuChamp = computed(
  () => props.erreur instanceof ErreurApi && CODES_DU_CHAMP.includes(props.erreur.code),
)
const erreurChamp = computed(() => {
  if (!refuseLocalement.value && !erreurDuChamp.value) return undefined
  const source = refuseLocalement.value ? new ErreurApi('PSEUDO_INVALIDE', 422) : props.erreur
  const pris = source instanceof ErreurApi && source.code === 'PSEUDO_DEJA_PRIS'
  const { passe, sauf, faire } =
    pris && props.contexte === 'changement' ? fr.changerPseudo.pris : texteErreur(source)
  return `${passe} ${sauf} ${faire}`
})

const erreurPanneau = computed(() =>
  props.erreur !== null && props.erreur !== undefined && !erreurDuChamp.value ? props.erreur : null,
)

const formulaire = useTemplateRef<HTMLFormElement>('formulaire')
onMounted(() => {
  if (props.focaliser) formulaire.value?.querySelector('input')?.focus()
})

function valider() {
  if (props.occupe) return
  const pseudo = normaliserPseudo(saisie.value)
  if (!pseudoAcceptable(pseudo)) {
    refuseLocalement.value = true
    return
  }
  saisie.value = pseudo
  emit('valider', pseudo)
}
</script>

<template>
  <form ref="formulaire" class="flex flex-col gap-4" novalidate @submit.prevent="valider">
    <PanneauErreur
      v-if="erreurPanneau"
      :erreur="erreurPanneau"
      :occupe="occupe"
      variante="secondaire"
      @reessayer="valider"
    />
    <UiChamp
      v-model="saisie"
      :etiquette="t('pseudo.etiquette')"
      :erreur="erreurChamp"
      autocomplete="nickname"
      autocapitalize="words"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="go"
      maxlength="40"
    />
    <UiBouton type="submit" :chargement="occupe">
      {{ occupe ? t('commun.patienter') : etiquetteBouton }}
    </UiBouton>
  </form>
</template>
