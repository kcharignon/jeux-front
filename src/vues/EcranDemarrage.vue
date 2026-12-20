<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

import PanneauErreur from '../composants/PanneauErreur.vue'
import { t } from '../i18n'

// Ecran neutre du demarrage d'un joueur deja connu : on retrouve son pseudo et sa salle (un appel).
// Pas de texte avant 400 ms (sinon il clignote) ; apres, une phrase : jamais de spinner sans phrase.
defineProps<{ erreur: unknown; occupe: boolean }>()
const emit = defineEmits<{ reessayer: [] }>()

const afficherTexte = ref(false)
let minuterie: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  minuterie = setTimeout(() => (afficherTexte.value = true), 400)
})
onBeforeUnmount(() => clearTimeout(minuterie))
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
    <PanneauErreur v-if="erreur" :erreur="erreur" :occupe="occupe" @reessayer="emit('reessayer')" />
    <p v-else-if="afficherTexte" role="status" class="text-center text-lg text-doux">
      {{ t('session.chargement') }}
    </p>
  </main>
</template>
