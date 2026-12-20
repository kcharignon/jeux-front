<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'

import UiBouton from '../composants/UiBouton.vue'
import { t } from '../i18n'
import { useSalleDirecteStore } from '../fonctionnalites/temps-reel/salleDirecte'

// Ecran de jeu PROVISOIRE (JF-006) : la salle a annonce une partie, tout le monde arrive ici. Le jeu lui-meme (JF-007 et
// suivants) remplace ce texte. La connexion en direct de la salle continue ici : le jeu en aura besoin.
const route = useRoute()
const router = useRouter()
const direct = useSalleDirecteStore()
const code = computed(() => String(route.params.code ?? '').toUpperCase())

onMounted(() => {
  // Une page rechargee ici n'a pas encore de direct : on le rouvre (deja suivi : ne fait rien).
  direct.suivre(code.value, null)
})
onBeforeRouteLeave((vers) => {
  if (vers.name !== 'salle') direct.arreter()
})
</script>

<template>
  <main class="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-5 py-6">
    <h1 class="text-center text-3xl font-bold">{{ t('jeu.titre') }}</h1>
    <p class="text-center text-lg">{{ t('jeu.corps') }}</p>
    <UiBouton @click="router.push({ name: 'salle', params: { code } })">{{
      t('jeu.retour')
    }}</UiBouton>
  </main>
</template>
