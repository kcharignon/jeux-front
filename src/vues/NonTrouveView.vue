<script setup lang="ts">
import { RouterLink } from 'vue-router'

import UiIllustration from '../composants/UiIllustration.vue'
import UiMessage from '../composants/UiMessage.vue'
import { t } from '../i18n'
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-5 py-6">
    <UiIllustration nom="introuvable" class="mx-auto w-full max-w-[16rem]" />
    <UiMessage
      role="status"
      :passe="t('introuvable.passe')"
      :sauf="t('introuvable.sauf')"
      :faire="t('introuvable.faire')"
    >
      <RouterLink
        to="/"
        class="inline-flex min-h-12 w-full items-center justify-center rounded-bouton bg-primaire px-6 py-2 text-base font-bold text-sur-primaire shadow-[0_4px_0_var(--primaire-survol)] hover:bg-primaire-survol sm:w-auto"
      >
        {{ t('commun.retourAccueil') }}
      </RouterLink>
    </UiMessage>
  </main>
</template>
