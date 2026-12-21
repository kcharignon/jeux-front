<script setup lang="ts">
import { computed } from 'vue'

import { libellePoints, pseudoDe } from '../fonctionnalites/jeu/partie'
import { t } from '../i18n'
import UiEtiquette from './UiEtiquette.vue'

// Le classement final. Le rang est un NOMBRE (jamais une medaille ou une couleur seule) ; deux joueurs a egalite ont le meme rang.
const props = defineProps<{
  classement: readonly { readonly joueur: string; readonly points: number }[]
  pseudos: ReadonlyMap<string, string>
  moi: string | null
}>()

const lignes = computed(() =>
  props.classement.map((ligne) => ({
    id: ligne.joueur,
    pseudo: pseudoDe(props.pseudos, ligne.joueur),
    points: ligne.points,
    rang: props.classement.findIndex((autre) => autre.points === ligne.points) + 1,
    moi: ligne.joueur === props.moi,
  })),
)
</script>

<template>
  <ol :aria-label="t('partie.classement')" class="flex flex-col gap-2">
    <li
      v-for="ligne in lignes"
      :key="ligne.id"
      class="flex min-h-14 items-center gap-3 rounded-carte bg-surface px-3 py-2"
    >
      <span class="w-7 text-center text-2xl font-bold" aria-hidden="true">{{ ligne.rang }}</span>
      <bdi class="min-w-0 flex-1 text-lg font-bold [overflow-wrap:anywhere]">
        <span class="sr-only">{{ ligne.rang }}. </span>{{ ligne.pseudo }}
      </bdi>
      <UiEtiquette v-if="ligne.moi">{{ t('salle.toi') }}</UiEtiquette>
      <span class="text-sm text-doux">{{ libellePoints(ligne.points) }}</span>
    </li>
  </ol>
</template>
