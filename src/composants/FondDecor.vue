<script setup lang="ts">
import FondScene from '../illustrations/FondScene.vue'

// Decor de fond : ambiance, jamais d'information. Il ne capte aucun toucher et reste sous le contenu.
// Son opacite (--scene-opacite, theme.css) est reglee pour que le texte garde un contraste AA (testee).
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 bottom-0 -z-10 h-[46dvh] max-h-[26rem] text-[var(--illu-encre)] opacity-[var(--scene-opacite)]"
    aria-hidden="true"
  >
    <FondScene class="size-full" />
  </div>
</template>
