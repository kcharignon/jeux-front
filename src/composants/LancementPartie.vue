<script setup lang="ts">
import { computed, ref } from 'vue'

import type { Jeu, Salle } from '../api/types'
import { jeuLancable, nomDuJeu, regleDeLancement, suisHote } from '../fonctionnalites/jeu/lancement'
import { explicationDeLancement } from '../fonctionnalites/jeu/texte'
import { t } from '../i18n'
import PanneauErreur from './PanneauErreur.vue'
import UiBouton from './UiBouton.vue'

// Les jeux de la salle : le catalogue, le bouton de l'hote, ou la partie en cours. AUCUNE regle ici : les nombres de joueurs
// viennent du catalogue, et le back reste juge (un refus s'affiche tel quel, avec ses trois phrases).
const props = defineProps<{
  salle: Salle
  /** Le catalogue ; `undefined` tant qu'il n'est pas arrive (ou s'il n'a pas pu l'etre). */
  jeux: readonly Jeu[] | undefined
  /** Erreur de lecture du catalogue (montree a l'hote seul : les autres n'ont rien a lancer). */
  erreurJeux: unknown
  /** Erreur du dernier lancement. */
  erreur: unknown
  occupe: boolean
}>()
const emit = defineEmits<{ lancer: [jeu: string]; entrer: []; rechargerJeux: [] }>()

const hote = computed(() => suisHote(props.salle))
const nombre = computed(() => props.salle.joueurs.length)
const principal = computed(() => jeuLancable(props.jeux, nombre.value)?.id ?? null)
const dernierJeu = ref<string | null>(null)
const nomEnCours = computed(() =>
  props.salle.partie ? nomDuJeu(props.jeux, props.salle.partie.jeu) : '',
)

function lancer(jeu: string) {
  dernierJeu.value = jeu
  emit('lancer', jeu)
}
function reessayer() {
  if (dernierJeu.value !== null) emit('lancer', dernierJeu.value)
}
</script>

<template>
  <section aria-labelledby="titre-jeux" class="flex flex-col gap-3">
    <h2 id="titre-jeux" class="text-lg font-bold">{{ t('jeu.titre') }}</h2>

    <template v-if="salle.partie">
      <p class="text-lg">{{ t('jeu.enCours', { jeu: nomEnCours }) }}</p>
      <UiBouton @click="emit('entrer')">{{ t('jeu.retourDansLaPartie') }}</UiBouton>
    </template>

    <template v-else>
      <ul v-if="jeux" class="flex flex-col gap-3">
        <li
          v-for="jeu in jeux"
          :key="jeu.id"
          class="flex flex-col gap-2 rounded-carte bg-surface px-3 py-3"
        >
          <p class="text-lg font-bold">{{ jeu.nom }}</p>
          <p class="text-sm text-doux">
            {{ t('jeu.joueursDe', { min: jeu.joueursMin, max: jeu.joueursMax }) }}
          </p>
          <template v-if="hote">
            <UiBouton
              :variante="principal === jeu.id ? 'primaire' : 'secondaire'"
              :desactive="regleDeLancement(jeu, nombre) !== 'ok'"
              :chargement="occupe && dernierJeu === jeu.id"
              :aria-describedby="
                regleDeLancement(jeu, nombre) === 'ok' ? undefined : `explication-${jeu.id}`
              "
              @click="lancer(jeu.id)"
            >
              {{ t('jeu.lancer', { jeu: jeu.nom }) }}
            </UiBouton>
            <p
              v-if="explicationDeLancement(jeu, regleDeLancement(jeu, nombre))"
              :id="`explication-${jeu.id}`"
              class="text-sm"
            >
              {{ explicationDeLancement(jeu, regleDeLancement(jeu, nombre)) }}
            </p>
          </template>
        </li>
      </ul>
      <p v-else-if="hote && !erreurJeux" role="status" class="text-doux">
        {{ t('jeu.chargement') }}
      </p>
      <PanneauErreur
        v-if="hote && erreurJeux && !jeux"
        :erreur="erreurJeux"
        variante="secondaire"
        @reessayer="emit('rechargerJeux')"
      />
      <p v-if="!hote" class="text-lg">{{ t('jeu.hoteVaLancer') }}</p>
    </template>

    <PanneauErreur
      v-if="erreur"
      :erreur="erreur"
      :occupe="occupe"
      variante="secondaire"
      @reessayer="reessayer"
    />
  </section>
</template>
