<script setup lang="ts">
import { computed } from 'vue'

import { pseudoDe } from '../fonctionnalites/jeu/partie'
import type { VueJeu } from '../fonctionnalites/temps-reel/protocolePartie'
import { t } from '../i18n'
import UiEtiquette from './UiEtiquette.vue'

// Les joueurs de la partie, en pastilles qui passent a la ligne. Qui dessine et qui a deja trouve se DIT en mots (« dessine »,
// « a trouvé ») : jamais la couleur seule. Pas de points ici : la révélation les donne en liste, la fin en classement.
const props = defineProps<{
  joueurs: VueJeu['joueurs']
  pseudos: ReadonlyMap<string, string>
  /** Mon identifiant public (mot « toi »). */
  moi: string | null
  dessinateur: string | null
}>()

const lignes = computed(() =>
  props.joueurs.map((joueur) => ({
    ...joueur,
    pseudo: pseudoDe(props.pseudos, joueur.id),
    moi: joueur.id === props.moi,
    dessine: joueur.id === props.dessinateur,
  })),
)
</script>

<template>
  <ul :aria-label="t('partie.joueurs')" class="flex flex-wrap gap-1.5">
    <li
      v-for="joueur in lignes"
      :key="joueur.id"
      class="flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-sm"
      :class="joueur.moi ? 'border-2 border-champ-bordure' : 'border-2 border-transparent'"
    >
      <bdi class="max-w-32 truncate font-bold">{{ joueur.pseudo }}</bdi>
      <span v-if="joueur.moi" class="sr-only">({{ t('salle.toi') }})</span>
      <UiEtiquette v-if="joueur.dessine" class="px-2 py-0 text-xs">{{
        t('partie.dessineChip')
      }}</UiEtiquette>
      <span v-if="joueur.aTrouve" class="inline-flex items-center gap-1 text-xs font-bold">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          class="size-4 shrink-0 text-accent-texte"
          fill="none"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
        {{ t('partie.aTrouve') }}
      </span>
    </li>
  </ul>
</template>
