<script setup lang="ts">
import { computed } from 'vue'

import { classerParPoints, libellePoints, pseudoDe } from '../fonctionnalites/jeu/partie'
import type { VueJeu } from '../fonctionnalites/temps-reel/protocolePartie'
import { t } from '../i18n'
import UiEtiquette from './UiEtiquette.vue'

// La revelation : le mot (dans le titre de l'ecran), ce que chacun a gagne a ce dessin et ses points en tout. Tout vient de la
// vue ; ce composant n'invente aucun score.
const props = defineProps<{
  vue: VueJeu
  pseudos: ReadonlyMap<string, string>
  moi: string | null
}>()

const lignes = computed(() =>
  classerParPoints(props.vue.joueurs).map((joueur) => ({
    id: joueur.id,
    pseudo: pseudoDe(props.pseudos, joueur.id),
    total: joueur.points,
    gain: props.vue.points?.[joueur.id] ?? 0,
    moi: joueur.id === props.moi,
  })),
)
const dernier = computed(() => props.vue.manche >= props.vue.manches)
</script>

<template>
  <section class="flex flex-col gap-3">
    <p class="text-doux">{{ dernier ? t('partie.resultats') : t('partie.prochain') }}</p>
    <ul :aria-label="t('partie.scores')" class="flex flex-col gap-2">
      <li
        v-for="ligne in lignes"
        :key="ligne.id"
        class="flex min-h-12 items-center gap-2 rounded-carte bg-surface px-3 py-2"
      >
        <bdi class="min-w-0 flex-1 text-lg font-bold [overflow-wrap:anywhere]">{{
          ligne.pseudo
        }}</bdi>
        <UiEtiquette v-if="ligne.moi">{{ t('salle.toi') }}</UiEtiquette>
        <span class="font-bold text-accent-texte">{{ t('partie.gain', { n: ligne.gain }) }}</span>
        <span class="w-24 text-right text-sm text-doux">{{ libellePoints(ligne.total) }}</span>
      </li>
    </ul>
  </section>
</template>
