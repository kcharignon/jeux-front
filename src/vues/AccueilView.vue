<script setup lang="ts">
import { t } from '../i18n'
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
    <h1 class="text-3xl font-bold">{{ t('accueil.titre') }}</h1>
    <p>{{ t('accueil.intro') }}</p>
  </main>
</template>
