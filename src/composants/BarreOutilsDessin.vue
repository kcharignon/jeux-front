<script setup lang="ts">
import { computed } from 'vue'

import {
  EPAISSEURS,
  NOMS_COULEURS,
  PALETTES,
  teinteSur,
  type OutilDessin,
  type Theme,
} from '../fonctionnalites/dessin'
import { t } from '../i18n'
import IconeDessin, { type NomIconeDessin } from './IconeDessin.vue'

// La barre d'outils du dessinateur : six outils, quatre epaisseurs, contour ou plein, seize couleurs. Chaque commande fait au
// moins 44 px, a un nom accessible et dit son etat par `aria-pressed` (jamais par la couleur seule). Elle ne dessine rien :
// elle ne fait que choisir ; le composant ZoneDessin dessine.
const props = defineProps<{ theme: Theme; peutAnnuler: boolean }>()
const emit = defineEmits<{ annuler: [] }>()
const outil = defineModel<OutilDessin>('outil', { required: true })
const couleur = defineModel<number>('couleur', { required: true })
const epaisseur = defineModel<number>('epaisseur', { required: true })
const plein = defineModel<boolean>('plein', { required: true })

const OUTILS = [
  { nom: 'crayon', icone: 'crayon', texte: 'dessin.crayon', nomAccessible: 'dessin.crayon' },
  { nom: 'carre', icone: 'carre', texte: 'dessin.carre', nomAccessible: 'dessin.carre' },
  { nom: 'rond', icone: 'rond', texte: 'dessin.rond', nomAccessible: 'dessin.rond' },
  {
    nom: 'triangle',
    icone: 'triangle',
    texte: 'dessin.triangle',
    nomAccessible: 'dessin.triangle',
  },
  { nom: 'pot', icone: 'pot', texte: 'dessin.pot', nomAccessible: 'dessin.potNom' },
] as const satisfies readonly {
  nom: OutilDessin
  icone: NomIconeDessin
  texte: Parameters<typeof t>[0]
  nomAccessible: Parameters<typeof t>[0]
}[]

const NOMS_EPAISSEURS = [
  'dessin.epaisseur.0',
  'dessin.epaisseur.1',
  'dessin.epaisseur.2',
  'dessin.epaisseur.3',
] as const
// Le point de chaque epaisseur, en pixels de l'ecran : de plus en plus gros, sans jamais depasser le bouton.
const POINTS = [6, 10, 16, 24]

const estForme = computed(() => outil.value !== 'crayon' && outil.value !== 'pot')
const teintes = computed(() => PALETTES[props.theme])

const bouton =
  'inline-flex cursor-pointer items-center justify-center rounded-bouton border-2 font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45'
const choisi = 'border-primaire bg-primaire text-sur-primaire'
const libre = 'border-champ-bordure bg-surface text-texte hover:bg-surface-douce'
</script>

<template>
  <div role="group" :aria-label="t('dessin.outils')" class="flex flex-col gap-1.5">
    <div class="flex gap-1">
      <button
        v-for="o in OUTILS"
        :key="o.nom"
        type="button"
        :aria-label="t(o.nomAccessible)"
        :aria-pressed="outil === o.nom"
        :class="[
          bouton,
          'min-h-12 min-w-11 flex-1 flex-col gap-0.5 px-0.5 py-1 text-xs',
          outil === o.nom ? choisi : libre,
        ]"
        @click="outil = o.nom"
      >
        <IconeDessin :nom="o.icone" />
        <span aria-hidden="true">{{ t(o.texte) }}</span>
      </button>
      <button
        type="button"
        :disabled="!peutAnnuler"
        :class="[bouton, 'min-h-12 min-w-11 flex-1 flex-col gap-0.5 px-0.5 py-1 text-xs', libre]"
        :aria-label="t('dessin.annuler')"
        @click="emit('annuler')"
      >
        <IconeDessin nom="annuler" />
        <span aria-hidden="true">{{ t('dessin.annuler') }}</span>
      </button>
    </div>

    <div class="flex items-center gap-1">
      <div role="group" :aria-label="t('dessin.epaisseurs')" class="flex gap-1">
        <button
          v-for="(nom, indice) in NOMS_EPAISSEURS"
          :key="nom"
          type="button"
          :aria-label="t(nom)"
          :aria-pressed="epaisseur === indice"
          :title="`${EPAISSEURS[indice]}`"
          :class="[bouton, 'size-11', epaisseur === indice ? choisi : libre]"
          @click="epaisseur = indice"
        >
          <span
            aria-hidden="true"
            class="rounded-full bg-current"
            :style="{ width: `${POINTS[indice]}px`, height: `${POINTS[indice]}px` }"
          />
        </button>
      </div>
      <div role="group" :aria-label="t('dessin.remplissage')" class="ml-auto flex gap-1">
        <button
          type="button"
          :disabled="!estForme"
          :aria-pressed="estForme && !plein"
          :class="[
            bouton,
            'min-h-11 min-w-14 flex-col px-1 text-xs',
            estForme && !plein ? choisi : libre,
          ]"
          @click="plein = false"
        >
          <IconeDessin nom="contour" class="size-5" /><span>{{ t('dessin.contour') }}</span>
        </button>
        <button
          type="button"
          :disabled="!estForme"
          :aria-pressed="estForme && plein"
          :class="[
            bouton,
            'min-h-11 min-w-14 flex-col px-1 text-xs',
            estForme && plein ? choisi : libre,
          ]"
          @click="plein = true"
        >
          <IconeDessin nom="plein" class="size-5" /><span>{{ t('dessin.plein') }}</span>
        </button>
      </div>
    </div>

    <div role="group" :aria-label="t('dessin.couleurs')" class="grid grid-cols-8">
      <button
        v-for="(teinte, indice) in teintes"
        :key="indice"
        type="button"
        :aria-label="
          indice === 0
            ? t('dessin.couleurGomme', { nom: NOMS_COULEURS[indice] })
            : (NOMS_COULEURS[indice] ?? '')
        "
        :aria-pressed="couleur === indice"
        class="flex size-11 cursor-pointer items-center justify-center justify-self-center"
        @click="couleur = indice"
      >
        <span
          aria-hidden="true"
          class="flex size-9 items-center justify-center rounded-full border-2"
          :class="couleur === indice ? 'border-4 border-texte' : 'border-champ-bordure'"
          :style="{ backgroundColor: teinte, color: teinteSur(teinte) }"
        >
          <IconeDessin v-if="couleur === indice" nom="coche" class="size-5" />
        </span>
      </button>
    </div>
  </div>
</template>
