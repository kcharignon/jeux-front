<script setup lang="ts">
import { ref, shallowRef } from 'vue'

import FondDecor from '../composants/FondDecor.vue'
import ZoneDessin from '../composants/ZoneDessin.vue'
import type { Action } from '../fonctionnalites/dessin'
import { t } from '../i18n'

// L'atelier : la zone de dessin seule, sans salle ni reseau. Il sert a essayer les outils, aux tests de bout en bout et aux
// captures. Il fait ce que fera la manche : chaque action emise est « envoyee » (ici, simplement gardee) et ajoutee tout de
// suite au dessin ; « Je regarde » montre le meme dessin tel que le voient les devineurs.
const actions = shallowRef<readonly unknown[]>([])
const feuille = ref(0)
const regarde = ref(false)

function ajouter(action: Action) {
  actions.value = [...actions.value, action]
}

function effacer() {
  actions.value = []
  feuille.value++
}

const bouton =
  'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-bouton border-2 px-3 text-sm font-bold transition-colors'
const choisi = 'border-primaire bg-primaire text-sur-primaire'
const libre = 'border-champ-bordure bg-surface text-texte hover:bg-surface-douce'
</script>

<template>
  <FondDecor />
  <main class="mx-auto flex h-dvh max-w-xl flex-col gap-2 p-2">
    <header class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <h1 class="text-lg font-bold">{{ t('dessin.atelier.titre') }}</h1>
      <p class="hidden text-sm text-doux sm:block">{{ t('dessin.atelier.intro') }}</p>
      <div
        role="group"
        :aria-label="t('dessin.atelier.mode')"
        class="ml-auto flex items-center gap-1"
      >
        <button
          type="button"
          :aria-pressed="!regarde"
          :class="[bouton, regarde ? libre : choisi]"
          @click="regarde = false"
        >
          {{ t('dessin.atelier.dessiner') }}
        </button>
        <button
          type="button"
          :aria-pressed="regarde"
          :class="[bouton, regarde ? choisi : libre]"
          @click="regarde = true"
        >
          {{ t('dessin.atelier.regarder') }}
        </button>
        <button type="button" :class="[bouton, libre]" @click="effacer">
          {{ t('dessin.atelier.effacer') }}
        </button>
      </div>
    </header>
    <div class="min-h-0 flex-1">
      <ZoneDessin :key="feuille" :actions="actions" :lecture="regarde" @action="ajouter" />
    </div>
  </main>
</template>
