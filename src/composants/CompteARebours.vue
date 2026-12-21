<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { secondesRestantes } from '../fonctionnalites/jeu/partie'
import { t } from '../i18n'

// Le temps qui reste a la phase : l'echeance est celle du SERVEUR, ramenee sur l'horloge de l'appareil (SuiviPartie), puis on
// decompte ici. A zero on affiche 0 et on ATTEND : c'est le serveur qui change la phase (un nouvel instantane), jamais ce compteur.
// Le lecteur d'ecran ne le lit pas a chaque seconde (`role="timer"` est muet par defaut) ; les 5 dernieres secondes se voient
// aussi a la forme (cadre plein), pas seulement a la couleur.
const props = defineProps<{
  /** Heure locale (ms) de la fin de la phase ; `null` : pas de compte a rebours. */
  fin: number | null
}>()

const maintenant = ref(Date.now())
let minuterie: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  minuterie = setInterval(() => (maintenant.value = Date.now()), 250)
})
onBeforeUnmount(() => clearInterval(minuterie))
// Une nouvelle echeance (nouvelle phase) se lit tout de suite, sans attendre le prochain battement
watch(
  () => props.fin,
  () => (maintenant.value = Date.now()),
)

const restant = computed(() => secondesRestantes(props.fin, maintenant.value))
const presse = computed(() => restant.value !== null && restant.value <= 5)
</script>

<template>
  <p
    v-if="restant !== null"
    role="timer"
    class="inline-flex min-h-9 min-w-16 items-center justify-center rounded-full px-3 text-base font-bold tabular-nums"
    :class="presse ? 'border-2 border-danger bg-danger-fond text-danger' : 'bg-surface-douce'"
  >
    <span class="sr-only">{{ t('partie.tempsRestant') }} : </span>
    {{ t('partie.secondes', { n: restant }) }}
  </p>
</template>
