<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'

import type { Jeu } from '../api/types'
import { regleDeLancement } from '../fonctionnalites/jeu/lancement'
import { explicationDeLancement } from '../fonctionnalites/jeu/texte'
import { t } from '../i18n'
import PanneauErreur from './PanneauErreur.vue'
import UiBouton from './UiBouton.vue'

// Ecran de jeu PROVISOIRE : la partie est en cours (le jeu lui-meme arrive avec JF-007), ou elle vient de finir (« Rejouer »
// pour l'hote, « Retour a la salle » pour tous). Aucune regle de jeu ici.
const props = defineProps<{
  /** Nom du jeu a montrer. */
  nom: string
  /** Le jeu dans le catalogue (ses bornes de joueurs), `undefined` s'il n'est pas connu. */
  jeu: Jeu | undefined
  /** La partie vient de finir. */
  fin: boolean
  hote: boolean
  nombreDeJoueurs: number
  /** Erreur du dernier « Rejouer ». */
  erreur: unknown
  occupe: boolean
}>()
const emit = defineEmits<{ rejouer: []; retour: [] }>()

const regle = computed(() =>
  props.jeu === undefined ? 'ok' : regleDeLancement(props.jeu, props.nombreDeJoueurs),
)
const explication = computed(() =>
  props.jeu === undefined ? null : explicationDeLancement(props.jeu, regle.value),
)

const titre = ref<HTMLElement | null>(null)
onMounted(() => titre.value?.focus())
// La fin de partie change l'ecran sous les yeux du joueur : le focus suit le titre, le lecteur d'ecran l'annonce.
watch(
  () => props.fin,
  async () => {
    await nextTick()
    titre.value?.focus()
  },
)
</script>

<template>
  <main class="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 py-6">
    <h1 ref="titre" tabindex="-1" class="text-3xl font-bold outline-none">
      {{ fin ? t('jeu.finie') : nom }}
    </h1>

    <template v-if="fin">
      <p v-if="!hote" class="text-lg">{{ t('jeu.hotePeutRelancer') }}</p>
      <template v-else>
        <UiBouton
          :variante="regle === 'ok' ? 'primaire' : 'secondaire'"
          :desactive="regle !== 'ok'"
          :chargement="occupe"
          :aria-describedby="explication ? 'explication-rejouer' : undefined"
          @click="emit('rejouer')"
        >
          {{ t('jeu.rejouer') }}
        </UiBouton>
        <p v-if="explication" id="explication-rejouer" class="text-sm">{{ explication }}</p>
      </template>
      <PanneauErreur
        v-if="erreur"
        :erreur="erreur"
        :occupe="occupe"
        variante="secondaire"
        @reessayer="emit('rejouer')"
      />
      <UiBouton
        :variante="hote && regle === 'ok' ? 'secondaire' : 'primaire'"
        @click="emit('retour')"
      >
        {{ t('jeu.retour') }}
      </UiBouton>
    </template>

    <template v-else>
      <p class="text-lg">{{ t('jeu.partieEnCours') }}</p>
      <p class="text-doux">{{ t('jeu.bientot') }}</p>
      <UiBouton @click="emit('retour')">{{ t('jeu.retour') }}</UiBouton>
    </template>
  </main>
</template>
