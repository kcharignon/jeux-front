<script setup lang="ts">
import { t } from '../i18n'

// « Copier le code » : bouton rond a icone (deux rectangles superposes, le geste classique de copie). L'icone passe
// brievement en coche quand le code vient d'etre copie ; le NOM du bouton, lui, ne change pas (la phrase « Code copie »
// est annoncee a part, dans la zone `aria-live` de la salle). Cible tactile de 48 px, au-dessus des 44 px demandes.
defineProps<{ copie: boolean }>()
const emit = defineEmits<{ copier: [] }>()
</script>

<template>
  <button
    type="button"
    class="inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-primaire bg-surface text-texte transition-transform duration-100 hover:bg-surface-douce active:translate-y-0.5"
    @click="emit('copier')"
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      class="size-6"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path v-if="copie" data-icone="coche" d="m5 12.5 4.5 4.5L19 7.5" />
      <template v-else>
        <rect data-icone="copier" x="9" y="9" width="12" height="12" rx="2.5" />
        <path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5" />
      </template>
    </svg>
    <span class="sr-only">{{ t('salle.copierCode') }}</span>
  </button>
</template>
