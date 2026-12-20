<script setup lang="ts">
import { ref } from 'vue'

import FondDecor from '../composants/FondDecor.vue'
import UiIllustration, { type NomIllustration } from '../composants/UiIllustration.vue'
import UiBouton from '../composants/UiBouton.vue'
import UiChamp from '../composants/UiChamp.vue'
import UiEtiquette from '../composants/UiEtiquette.vue'
import UiMessage from '../composants/UiMessage.vue'
import { ErreurApi } from '../api/erreurs'
import { t } from '../i18n'
import { texteErreur } from '../i18n/erreurs'

// Catalogue public (ADR 0001 point 8) : montre chaque jeton, composant et illustration, en clair ET en sombre.
const JETONS = [
  'fond',
  'surface',
  'surface-douce',
  'texte',
  'texte-doux',
  'primaire',
  'sur-primaire',
  'accent-texte',
  'danger',
  'danger-fond',
  'champ-bordure',
] as const

const PIECES: NomIllustration[] = [
  'heros',
  'attente',
  'erreur',
  'introuvable',
  'de',
  'pion',
  'cartes',
]
const PLANCHES = ['clair', 'sombre'] as const

const pseudo = ref('')
const exempleErreur = texteErreur(new ErreurApi('SALLE_PLEINE', 409))
</script>

<template>
  <FondDecor />
  <main class="mx-auto flex max-w-3xl flex-col gap-10 p-5 pb-24">
    <header>
      <h1 class="text-3xl font-bold">{{ t('design.titre') }}</h1>
      <p class="mt-2 text-doux">{{ t('design.intro') }}</p>
    </header>

    <section class="flex flex-col gap-3" aria-labelledby="design-couleurs">
      <h2 id="design-couleurs" class="text-xl font-bold">{{ t('design.couleurs') }}</h2>
      <ul class="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3">
        <li
          v-for="jeton in JETONS"
          :key="jeton"
          class="flex items-center gap-3 rounded-bouton bg-surface p-2"
        >
          <span
            class="size-8 shrink-0 rounded-full border-2 border-champ-bordure"
            :style="{ background: `var(--${jeton})` }"
          ></span>
          <code class="text-sm break-all">{{ jeton }}</code>
        </li>
      </ul>
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="design-boutons">
      <h2 id="design-boutons" class="text-xl font-bold">{{ t('design.boutons') }}</h2>
      <UiBouton>{{ t('design.bouton.primaire') }}</UiBouton>
      <UiBouton variante="secondaire">{{ t('design.bouton.secondaire') }}</UiBouton>
      <UiBouton variante="discret">{{ t('design.bouton.discret') }}</UiBouton>
      <UiBouton chargement>{{ t('design.bouton.chargement') }}</UiBouton>
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="design-champs">
      <h2 id="design-champs" class="text-xl font-bold">{{ t('design.champs') }}</h2>
      <UiChamp
        v-model="pseudo"
        :etiquette="t('design.champ.etiquette')"
        :aide="t('design.champ.aide')"
      />
      <UiChamp
        :model-value="'x'"
        :etiquette="t('design.champ.etiquette')"
        :erreur="t('design.champ.erreur')"
      />
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="design-messages">
      <h2 id="design-messages" class="text-xl font-bold">{{ t('design.messages') }}</h2>
      <UiMessage role="status" v-bind="exempleErreur" />
      <UiMessage
        role="status"
        ton="info"
        v-bind="texteErreur(new ErreurApi('NON_AUTHENTIFIE', 401))"
      />
      <p class="flex gap-2">
        <UiEtiquette>{{ t('design.etiquette.hote') }}</UiEtiquette>
        <UiEtiquette>{{ t('design.etiquette.toi') }}</UiEtiquette>
      </p>
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="design-illustrations">
      <h2 id="design-illustrations" class="text-xl font-bold">{{ t('design.illustrations') }}</h2>
      <!-- Planche de contact : chaque piece, sur le fond clair ET sur le fond sombre. -->
      <div
        v-for="planche in PLANCHES"
        :key="planche"
        :data-theme="planche"
        :data-planche="planche"
        class="rounded-carte bg-fond p-4 text-texte"
      >
        <h3 class="mb-3 font-bold">{{ t(`design.planche.${planche}`) }}</h3>
        <ul class="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <li v-for="piece in PIECES" :key="piece" class="flex flex-col items-center gap-1">
            <UiIllustration :nom="piece" class="w-full max-w-40" />
            <span class="text-sm text-doux">{{ t(`design.illustration.${piece}`) }}</span>
          </li>
        </ul>
      </div>
    </section>
  </main>
</template>
