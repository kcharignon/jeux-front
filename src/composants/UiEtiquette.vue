<script setup lang="ts">
// Petite etiquette de texte (« Hote », « toi ») : l'information est dans le mot, jamais dans la couleur seule.
</script>

<template>
  <span
    class="inline-flex items-center rounded-full bg-surface-douce px-2.5 py-0.5 text-sm font-bold text-texte"
  >
    <slot />
  </span>
</template>
