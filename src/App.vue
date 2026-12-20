<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { ref } from 'vue'
import { RouterView, useRouter } from 'vue-router'

import { demarrerSession } from './fonctionnalites/session/demarrage'
import { useSessionStore } from './fonctionnalites/session/session'
import EcranDemarrage from './vues/EcranDemarrage.vue'

const session = useSessionStore()
const router = useRouter()
const queryClient = useQueryClient()
const occupe = ref(false)

// « Reessayer » apres une erreur au demarrage : on relit le joueur, puis on rejoue la garde sur la page demandee.
async function reessayer() {
  occupe.value = true
  try {
    await demarrerSession(session, queryClient)
    if (session.erreurDemarrage === null) {
      const { path, query, hash } = router.currentRoute.value
      await router.replace({ path, query, hash, force: true })
    }
  } finally {
    occupe.value = false
  }
}
</script>

<template>
  <EcranDemarrage
    v-if="session.statut === 'inconnu' || session.erreurDemarrage !== null"
    :erreur="session.erreurDemarrage"
    :occupe="occupe"
    @reessayer="reessayer"
  />
  <RouterView v-else />
</template>
