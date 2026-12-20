<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'

// Les pieces sont chargees a la demande : le premier ecran n'embarque que celle dont il a besoin.
const PIECES = {
  heros: defineAsyncComponent(() => import('../illustrations/IllustrationHeros.vue')),
  attente: defineAsyncComponent(() => import('../illustrations/IllustrationAttente.vue')),
  erreur: defineAsyncComponent(() => import('../illustrations/IllustrationErreur.vue')),
  introuvable: defineAsyncComponent(() => import('../illustrations/IllustrationIntrouvable.vue')),
  de: defineAsyncComponent(() => import('../illustrations/IconeDe.vue')),
  pion: defineAsyncComponent(() => import('../illustrations/IconePion.vue')),
  cartes: defineAsyncComponent(() => import('../illustrations/IconeCartes.vue')),
}

export type NomIllustration = keyof typeof PIECES

const props = defineProps<{ nom: NomIllustration }>()
const piece = computed(() => PIECES[props.nom])
// Personnages : 280 x 220. Icones : carrees. La place est reservee d'avance (pas de saut de mise en page).
const forme = computed(() =>
  ['de', 'pion', 'cartes'].includes(props.nom) ? 'aspect-square' : 'aspect-[280/220]',
)
</script>

<template>
  <div class="text-[var(--illu-encre)]" :class="forme" aria-hidden="true">
    <component :is="piece" class="size-full" />
  </div>
</template>
