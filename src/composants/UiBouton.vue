<script setup lang="ts">
// Bouton de l'application : cible tactile de 48 px, un seul bouton principal par ecran.
// `chargement` le desactive le temps de l'appel (un double toucher n'envoie qu'une requete).
withDefaults(
  defineProps<{
    variante?: 'primaire' | 'secondaire' | 'discret'
    type?: 'button' | 'submit'
    chargement?: boolean
  }>(),
  { variante: 'primaire', type: 'button', chargement: false },
)
</script>

<template>
  <button
    :type="type"
    :disabled="chargement"
    :aria-busy="chargement || undefined"
    class="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-bouton px-6 py-2 text-center text-base font-bold transition-transform duration-100 disabled:cursor-wait disabled:opacity-70 sm:w-auto"
    :class="{
      'bg-primaire text-sur-primaire shadow-[0_4px_0_var(--primaire-survol)] hover:bg-primaire-survol active:translate-y-0.5 active:shadow-[0_2px_0_var(--primaire-survol)]':
        variante === 'primaire',
      'border-2 border-primaire bg-surface text-texte hover:bg-surface-douce':
        variante === 'secondaire',
      'text-texte underline decoration-2 underline-offset-4 hover:bg-surface-douce':
        variante === 'discret',
    }"
  >
    <slot />
  </button>
</template>
