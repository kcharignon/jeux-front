<script setup lang="ts">
import { computed, ref } from 'vue'

import { t } from '../i18n'

// Code de la salle en grand (on le lit a voix haute). Lecteur d'ecran : « Salle K 7 M 2 Q X », lettre par lettre.
// Le slot accueille ce qui se pose a droite du code (le bouton « Copier le code ») : hors du titre, qui ne lit que la salle.
const props = defineProps<{ code: string }>()
const titre = ref<HTMLElement | null>(null)
const epele = computed(() => [...props.code].join(' '))

defineExpose({
  /** Apres l'arrivee dans la salle : le focus va sur le titre, le lecteur d'ecran annonce la salle. */
  focaliser: () => titre.value?.focus(),
})
</script>

<template>
  <div class="flex items-end justify-center gap-3">
    <h1 ref="titre" tabindex="-1" class="text-center outline-none">
      <span class="block text-base font-bold text-doux">{{ t('salle.titre') }}</span>
      <span aria-hidden="true" class="block pl-[0.18em] text-5xl font-bold tracking-[0.18em]">
        {{ code }}
      </span>
      <span class="sr-only">{{ epele }}</span>
    </h1>
    <slot />
  </div>
</template>
