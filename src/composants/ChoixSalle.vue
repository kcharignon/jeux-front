<script setup lang="ts">
import { t } from '../i18n'
import UiBouton from './UiBouton.vue'

// « Tu es deja dans une salle » : on ne sort JAMAIS un joueur de sa salle a son insu. Il choisit.
defineProps<{ code: string; salleActuelle: string; occupe: boolean }>()
const emit = defineEmits<{ rejoindre: []; rester: [] }>()
</script>

<template>
  <main class="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-5 py-6">
    <h1 class="text-3xl font-bold">{{ t('ailleurs.titre') }}</h1>
    <p class="text-lg">{{ t('ailleurs.corps', { actuelle: salleActuelle, code }) }}</p>
    <UiBouton :chargement="occupe" @click="emit('rejoindre')">
      {{ t('ailleurs.rejoindre', { code }) }}
    </UiBouton>
    <UiBouton variante="secondaire" @click="emit('rester')">{{ t('ailleurs.rester') }}</UiBouton>
  </main>
</template>
