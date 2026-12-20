<script setup lang="ts">
import { computed } from 'vue'

import { t } from '../i18n'
import { codeDeErreur, texteErreur } from '../i18n/erreurs'
import PanneauErreur from './PanneauErreur.vue'
import UiBouton from './UiBouton.vue'
import UiIllustration from './UiIllustration.vue'
import UiMessage from './UiMessage.vue'

// Une salle qui ne s'ouvre pas : les trois phrases du code et, selon le code, la bonne issue en un geste.
// (« introuvable », « pleine » et « plus dans la salle » proposent de creer SA salle ; le reste propose de reessayer.)
const props = defineProps<{
  erreur: unknown
  /** Erreur de « Creer une salle » depuis ce panneau (la salle d'origine reste a l'ecran). */
  erreurCreation: unknown
  codeSalle: string
  occupe: boolean
}>()
const emit = defineEmits<{ reessayer: []; creer: []; accueil: [] }>()

const codeErreur = computed(() => codeDeErreur(props.erreur))
const introuvable = computed(() => codeErreur.value === 'SALLE_INTROUVABLE')
const avecCreer = computed(() =>
  ['SALLE_INTROUVABLE', 'SALLE_PLEINE', 'PAS_DANS_LA_SALLE'].includes(codeErreur.value),
)
const texteReessayer = computed(() =>
  codeErreur.value === 'PAS_DANS_LA_SALLE'
    ? t('salle.rejoindreCode', { code: props.codeSalle })
    : t('commun.reessayer'),
)
</script>

<template>
  <main class="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-5 py-6">
    <UiIllustration
      :nom="introuvable ? 'introuvable' : 'erreur'"
      class="mx-auto w-full max-w-[11rem]"
    />
    <UiMessage v-if="avecCreer" v-bind="texteErreur(erreur)">
      <template v-if="introuvable">
        <UiBouton :chargement="occupe" @click="emit('creer')">{{ t('accueil.creer') }}</UiBouton>
        <UiBouton variante="secondaire" @click="emit('accueil')">
          {{ t('commun.retourAccueil') }}
        </UiBouton>
      </template>
      <template v-else>
        <UiBouton :chargement="occupe" @click="emit('reessayer')">{{ texteReessayer }}</UiBouton>
        <UiBouton variante="secondaire" :chargement="occupe" @click="emit('creer')">
          {{ t('accueil.creer') }}
        </UiBouton>
      </template>
    </UiMessage>
    <template v-else>
      <PanneauErreur :erreur="erreur" :occupe="occupe" @reessayer="emit('reessayer')" />
      <UiBouton variante="discret" @click="emit('accueil')">{{
        t('commun.retourAccueil')
      }}</UiBouton>
    </template>
    <PanneauErreur
      v-if="erreurCreation"
      :erreur="erreurCreation"
      :occupe="occupe"
      variante="secondaire"
      @reessayer="emit('creer')"
    />
  </main>
</template>
