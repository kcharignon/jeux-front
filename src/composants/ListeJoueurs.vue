<script setup lang="ts">
import type { JoueurDansSalle } from '../api/types'
import { t } from '../i18n'
import UiEtiquette from './UiEtiquette.vue'
import UiIllustration from './UiIllustration.vue'

// Les joueurs de la salle, dans l'ordre d'arrivee (qui ne change jamais, meme quand quelqu'un change de pseudo) : la cle
// de liste est l'identifiant PUBLIC du membre, jamais le pseudo (il peut changer entre deux lectures). Sa propre ligne est un bouton : la toucher
// ouvre « Changer de pseudo ». « Hote » et « toi » sont des MOTS : l'information ne tient jamais a la couleur du pion.
// `presents` : qui est connecte en ce moment (`null` : on ne sait pas, rien n'est montre). Un joueur hors ligne reste dans la
// liste (il revient) : rond vide et mot « Hors ligne », jamais la couleur seule.
const props = withDefaults(
  defineProps<{ joueurs: readonly JoueurDansSalle[]; presents?: readonly string[] | null }>(),
  { presents: null },
)
const emit = defineEmits<{ renommer: [] }>()

const horsLigne = (joueur: JoueurDansSalle): boolean =>
  props.presents !== null && !joueur.estMoi && !props.presents.includes(joueur.id)

const COULEURS = ['menthe', 'corail', 'ambre', 'indigo', 'rose', 'ciel'] as const
function styleDuPion(index: number) {
  const couleur = COULEURS[index % COULEURS.length]
  return { '--pion': `var(--illu-${couleur})`, '--pion-ombre': `var(--illu-${couleur}-ombre)` }
}
</script>

<template>
  <ul :aria-label="t('salle.joueurs')" class="flex flex-col gap-2">
    <li v-for="(joueur, index) in joueurs" :key="joueur.id">
      <component
        :is="joueur.estMoi ? 'button' : 'div'"
        :type="joueur.estMoi ? 'button' : undefined"
        class="flex min-h-14 w-full items-center gap-3 rounded-carte bg-surface px-3 py-2 text-left"
        :class="
          joueur.estMoi && 'cursor-pointer border-2 border-champ-bordure hover:bg-surface-douce'
        "
        @click="joueur.estMoi && emit('renommer')"
      >
        <UiIllustration
          nom="pion"
          class="size-10 shrink-0"
          :class="horsLigne(joueur) && 'opacity-50'"
          :style="styleDuPion(index)"
        />
        <bdi class="min-w-0 flex-1 text-lg font-bold [overflow-wrap:anywhere]">{{
          joueur.pseudo
        }}</bdi>
        <template v-if="presents !== null && !joueur.estMoi">
          <span
            v-if="horsLigne(joueur)"
            class="flex shrink-0 items-center gap-1.5 text-sm text-doux"
          >
            <span class="size-3 rounded-full border-2 border-doux" aria-hidden="true" />
            {{ t('salle.horsLigne') }}
          </span>
          <span v-else class="shrink-0">
            <span class="block size-3 rounded-full bg-primaire" aria-hidden="true" />
            <span class="sr-only">{{ t('salle.enLigne') }}</span>
          </span>
        </template>
        <UiEtiquette v-if="joueur.estHote">{{ t('salle.hote') }}</UiEtiquette>
        <UiEtiquette v-if="joueur.estMoi">{{ t('salle.toi') }}</UiEtiquette>
        <template v-if="joueur.estMoi">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            class="size-5 shrink-0"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
            <path d="m13.5 6.5 4 4" />
          </svg>
          <span class="sr-only">{{ t('pseudo.changer') }}</span>
        </template>
      </component>
    </li>
  </ul>
</template>
