<script setup lang="ts">
import { t } from '../i18n'
import UiBouton from './UiBouton.vue'

// Le choix du mot : le dessinateur touche l'un des trois mots proposes, les autres attendent. Une fois un mot touche, les
// boutons se grisent le temps que le serveur change de phase (un seul envoi, meme avec deux touchers). Sans choix a temps,
// le serveur prend le premier mot : ce composant ne decide rien.
defineProps<{
  /** Les trois mots (`null` : je ne suis pas le dessinateur). */
  propositions: readonly string[] | null
  /** Le mot deja touche (envoye, en attente du serveur). */
  choisi: string | null
}>()
const emit = defineEmits<{ choisir: [mot: string] }>()
</script>

<template>
  <section v-if="propositions" class="flex flex-col gap-3">
    <p class="text-doux">{{ t('partie.choisisAide') }}</p>
    <ul class="flex flex-col gap-3">
      <li v-for="mot in propositions" :key="mot">
        <UiBouton
          variante="secondaire"
          class="text-xl"
          :chargement="choisi === mot"
          :desactive="choisi !== null && choisi !== mot"
          @click="emit('choisir', mot)"
        >
          {{ mot }}
        </UiBouton>
      </li>
    </ul>
  </section>
</template>
