<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { ErreurApi } from '../api/erreurs'
import { normaliserPseudo, pseudoAcceptable } from '../fonctionnalites/session/pseudo'
import { t } from '../i18n'
import { texteErreur } from '../i18n/erreurs'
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
}>()
const emit = defineEmits<{ valider: [pseudo: string] }>()

const saisie = ref(props.pseudoInitial)
const refuseLocalement = ref(false)

watch(saisie, () => (refuseLocalement.value = false))

const erreurChamp = computed(() => {
  const invalide =
    refuseLocalement.value ||
    (props.erreur instanceof ErreurApi && props.erreur.code === 'PSEUDO_INVALIDE')
  if (!invalide) return undefined
  const { passe, sauf, faire } = texteErreur(new ErreurApi('PSEUDO_INVALIDE', 422))
  return `${passe} ${sauf} ${faire}`
})

const erreurPanneau = computed(() =>
  props.erreur !== null &&
  !(props.erreur instanceof ErreurApi && props.erreur.code === 'PSEUDO_INVALIDE')
    ? props.erreur
    : null,
)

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
  <form class="flex flex-col gap-4" novalidate @submit.prevent="valider">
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
