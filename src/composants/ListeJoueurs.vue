<script setup lang="ts">
import type { JoueurDansSalle } from '../api/types'
import { t } from '../i18n'
import UiEtiquette from './UiEtiquette.vue'
import UiIllustration from './UiIllustration.vue'

// Les joueurs de la salle, dans l'ordre d'arrivee. Le pseudo sert de cle (unique dans la salle).
// « Hote » et « toi » sont des MOTS : l'information ne tient jamais a la couleur du pion.
defineProps<{ joueurs: readonly JoueurDansSalle[] }>()

const COULEURS = ['menthe', 'corail', 'ambre', 'indigo', 'rose', 'ciel'] as const
function styleDuPion(index: number) {
  const couleur = COULEURS[index % COULEURS.length]
  return { '--pion': `var(--illu-${couleur})`, '--pion-ombre': `var(--illu-${couleur}-ombre)` }
}
</script>

<template>
  <ul :aria-label="t('salle.joueurs')" class="flex flex-col gap-2">
    <li
      v-for="(joueur, index) in joueurs"
      :key="joueur.pseudo"
      class="flex items-center gap-3 rounded-carte bg-surface px-3 py-2"
    >
      <UiIllustration nom="pion" class="size-10 shrink-0" :style="styleDuPion(index)" />
      <bdi class="min-w-0 flex-1 text-lg font-bold [overflow-wrap:anywhere]">{{
        joueur.pseudo
      }}</bdi>
      <UiEtiquette v-if="joueur.estHote">{{ t('salle.hote') }}</UiEtiquette>
      <UiEtiquette v-if="joueur.estMoi">{{ t('salle.toi') }}</UiEtiquette>
    </li>
  </ul>
</template>
