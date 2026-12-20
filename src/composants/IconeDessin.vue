<script setup lang="ts">
// Les icones des outils de dessin : traits plats de 2 px, hautes de 24, decoratives (le nom est porte par le bouton).
export type NomIconeDessin =
  'crayon' | 'carre' | 'rond' | 'triangle' | 'pot' | 'annuler' | 'contour' | 'plein' | 'coche'

defineProps<{ nom: NomIconeDessin }>()
</script>

<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    class="size-6 shrink-0"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <template v-if="nom === 'crayon'">
      <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </template>
    <rect v-else-if="nom === 'carre'" x="4.5" y="4.5" width="15" height="15" rx="1.5" />
    <circle v-else-if="nom === 'rond'" cx="12" cy="12" r="8" />
    <path v-else-if="nom === 'triangle'" d="M5 5v14h14L5 5Z" />
    <template v-else-if="nom === 'pot'">
      <path d="m4.5 12 7-7 7 7-6 6a2 2 0 0 1-2.8 0L4.5 12Z" />
      <path d="M4.5 12h14" />
      <path d="M20.5 15.5s1.5 2 1.5 3a1.5 1.5 0 0 1-3 0c0-1 1.5-3 1.5-3Z" />
    </template>
    <template v-else-if="nom === 'annuler'">
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </template>
    <rect v-else-if="nom === 'contour'" x="5" y="5" width="14" height="14" rx="1.5" />
    <rect
      v-else-if="nom === 'plein'"
      x="5"
      y="5"
      width="14"
      height="14"
      rx="1.5"
      fill="currentColor"
    />
    <path v-else d="m5 12.5 4.5 4.5L19 7.5" stroke-width="3" />
  </svg>
</template>
