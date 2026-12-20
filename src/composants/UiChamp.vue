<script setup lang="ts">
import { computed, useId } from 'vue'

// Champ de saisie : etiquette visible, 16 px au moins (iOS ne zoome pas), erreur annoncee et reliee au champ.
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  etiquette: string
  /** Aide courte sous le champ. */
  aide?: string
  /** Message d'erreur : le champ est alors marque invalide. */
  erreur?: string
}>()

const modele = defineModel<string>({ default: '' })

const identifiant = useId()
const idAide = computed(() => (props.aide ? `${identifiant}-aide` : undefined))
const idErreur = computed(() => (props.erreur ? `${identifiant}-erreur` : undefined))
const decrit = computed(() => [idErreur.value, idAide.value].filter(Boolean).join(' ') || undefined)
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label :for="identifiant" class="text-base font-bold text-texte">{{ etiquette }}</label>
    <input
      :id="identifiant"
      v-model="modele"
      v-bind="$attrs"
      :aria-invalid="erreur ? 'true' : undefined"
      :aria-describedby="decrit"
      class="min-h-12 w-full rounded-bouton border-2 bg-surface px-4 text-base text-texte placeholder:text-doux"
      :class="erreur ? 'border-danger' : 'border-champ-bordure'"
    />
    <p v-if="aide" :id="idAide" class="text-sm text-doux">{{ aide }}</p>
    <p v-if="erreur" :id="idErreur" role="alert" class="text-sm font-bold text-danger">
      {{ erreur }}
    </p>
  </div>
</template>
