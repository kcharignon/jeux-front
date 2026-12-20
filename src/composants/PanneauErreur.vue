<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { ErreurApi } from '../api/erreurs'
import { t } from '../i18n'
import { texteErreur } from '../i18n/erreurs'
import UiBouton from './UiBouton.vue'
import UiMessage from './UiMessage.vue'

// Panneau d'erreur d'une action : les trois phrases du code, et « Reessayer ».
// Sur « trop de requetes », le bouton ne se reactive qu'apres le delai donne par le serveur (Retry-After).
const props = defineProps<{
  erreur: unknown
  occupe?: boolean
  /** `secondaire` quand l'ecran a deja son propre bouton principal (un seul bouton principal par ecran). */
  variante?: 'primaire' | 'secondaire'
}>()
const emit = defineEmits<{ reessayer: [] }>()

const texte = computed(() => texteErreur(props.erreur))
const secondesRestantes = ref(0)
let minuterie: ReturnType<typeof setInterval> | undefined

function arreter() {
  if (minuterie !== undefined) clearInterval(minuterie)
  minuterie = undefined
}

watch(
  () => props.erreur,
  (erreur) => {
    arreter()
    const attente =
      erreur instanceof ErreurApi && erreur.code === 'TROP_DE_REQUETES'
        ? (erreur.reessayerDans ?? 0)
        : 0
    secondesRestantes.value = attente
    if (attente > 0) {
      minuterie = setInterval(() => {
        secondesRestantes.value -= 1
        if (secondesRestantes.value <= 0) arreter()
      }, 1000)
    }
  },
  { immediate: true },
)

onBeforeUnmount(arreter)
</script>

<template>
  <UiMessage v-bind="texte">
    <UiBouton
      :variante="variante ?? 'primaire'"
      :chargement="occupe || secondesRestantes > 0"
      @click="emit('reessayer')"
    >
      {{ t('commun.reessayer') }}
    </UiBouton>
  </UiMessage>
</template>
