<script setup lang="ts">
import UiIllustration from '../composants/UiIllustration.vue'
import { useMoiRequete } from '../fonctionnalites/session/requetes'
import { t } from '../i18n'

// Accueil provisoire (JF-004) : on dit bonjour. Creer ou rejoindre une salle arrive avec JF-005.
const moi = useMoiRequete()
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5 py-6">
    <UiIllustration nom="heros" class="mx-auto w-full max-w-[14rem]" />
    <h1 v-if="moi.data.value" class="text-3xl font-bold [overflow-wrap:anywhere]">
      {{ t('accueil.salut') }} <bdi>{{ moi.data.value.pseudo }}</bdi>
    </h1>
  </main>
</template>
