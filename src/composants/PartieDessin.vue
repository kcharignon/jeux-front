<script setup lang="ts">
import { computed, ref } from 'vue'

import type { Action } from '../fonctionnalites/dessin'
import { feuillePleine, indiceEspace, nombreDeLettres } from '../fonctionnalites/jeu/partie'
import type { Tentative, VueJeu } from '../fonctionnalites/temps-reel/protocolePartie'
import { t } from '../i18n'
import UiBouton from './UiBouton.vue'
import ZoneDessin from './ZoneDessin.vue'

// La phase « dessin » : le dessinateur dessine, les devineurs regardent et proposent, les spectateurs regardent. Tout ce
// qui s'affiche vient de la vue : le mot n'y est que pour le dessinateur, et ce composant ne le cherche nulle part ailleurs.
const props = defineProps<{
  vue: VueJeu
  actions: readonly Action[]
  /** Change quand le dessin est remplace (autre dessin, reprise complete) : la cle de la zone de dessin. */
  feuille: number
  /** Mes propositions, avec celles que la vue ne porte pas encore. */
  tentatives: readonly Tentative[]
  /** Dernier refus du serveur, en une phrase (ou `null`). */
  refus: string | null
  /** La ligne est coupee : on ne propose pas dans le vide. */
  hors: boolean
}>()
const emit = defineEmits<{ dessiner: [action: Action]; deviner: [texte: string] }>()

const dessinateur = computed(() => props.vue.role === 'dessinateur')
const pleine = computed(() => feuillePleine(props.actions))
const aTrouve = computed(() => props.tentatives.some((tentative) => tentative.trouve))
const peutProposer = computed(() => props.vue.role === 'devineur' && !aTrouve.value)
const dernieres = computed(() => props.tentatives.slice(-4))

const texte = ref('')
const champ = ref<HTMLInputElement | null>(null)
function proposer() {
  const propose = texte.value.trim()
  if (propose === '' || props.hors) return
  emit('deviner', propose)
  texte.value = ''
  // Le clavier reste ouvert : on enchaine les propositions
  champ.value?.focus()
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-2">
    <div class="min-h-0 flex-1">
      <ZoneDessin
        :key="feuille"
        :actions="actions"
        :lecture="!dessinateur || pleine"
        @action="emit('dessiner', $event)"
      />
    </div>

    <p v-if="dessinateur" class="text-center text-sm text-doux">
      {{ pleine ? t('partie.feuillePleine') : t('partie.dessineAide') }}
    </p>

    <template v-else>
      <p v-if="vue.indice" class="text-center">
        <span aria-hidden="true" class="block text-2xl font-bold tracking-widest">{{
          indiceEspace(vue.indice)
        }}</span>
        <span class="sr-only"
          >{{ t('partie.indiceEtiquette') }} :
          {{ t('partie.indice', { n: nombreDeLettres(vue.indice) }) }}</span
        >
      </p>

      <ul
        v-if="dernieres.length > 0"
        :aria-label="t('partie.tesPropositions')"
        class="flex flex-wrap justify-center gap-1.5 text-sm"
      >
        <li
          v-for="(tentative, i) in dernieres"
          :key="`${i}-${tentative.texte}`"
          class="flex items-center gap-1.5 rounded-full border-2 px-2.5 py-0.5"
          :class="tentative.trouve ? 'border-primaire' : 'border-champ-bordure'"
        >
          <bdi class="max-w-40 truncate">{{ tentative.texte }}</bdi>
          <span class="font-bold">{{
            tentative.trouve ? t('partie.bonMot') : t('partie.pasCa')
          }}</span>
        </li>
      </ul>

      <form v-if="peutProposer" class="flex flex-col gap-1" @submit.prevent="proposer">
        <label for="proposition" class="text-sm font-bold">{{ t('partie.proposition') }}</label>
        <div class="flex gap-2">
          <input
            id="proposition"
            ref="champ"
            v-model="texte"
            type="text"
            maxlength="60"
            enterkeyhint="send"
            autocomplete="off"
            autocapitalize="off"
            autocorrect="off"
            spellcheck="false"
            class="min-h-12 min-w-0 flex-1 rounded-bouton border-2 border-champ-bordure bg-surface px-4 text-base text-texte"
          />
          <!-- Le bouton ne vole pas le focus : le clavier reste ouvert entre deux propositions -->
          <UiBouton type="submit" class="w-auto! shrink-0" :desactive="hors" @pointerdown.prevent>
            {{ t('partie.proposer') }}
          </UiBouton>
        </div>
      </form>
      <p v-else-if="vue.role === 'devineur'" class="text-center font-bold">
        {{ t('partie.tuAsTrouve') }}
      </p>
    </template>

    <p v-if="refus" role="status" class="text-center text-sm font-bold text-danger">{{ refus }}</p>
  </div>
</template>
