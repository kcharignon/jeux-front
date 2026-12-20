<script setup lang="ts">
// Message en trois phrases (docs/principes-produit.md) : ce qui s'est passe, ce qui est sauf, quoi faire.
// Jamais d'illustration ici : une erreur de saisie se lit en un coup d'oeil, sans decor.
defineProps<{
  passe: string
  sauf: string
  faire: string
  /** `alert` annonce tout de suite (erreur d'une action) ; `status` reste poli. */
  role?: 'alert' | 'status'
}>()
</script>

<template>
  <section
    :role="role ?? 'alert'"
    class="rounded-carte border-2 border-danger bg-danger-fond p-4 text-texte"
  >
    <p class="text-base font-bold text-danger">{{ passe }}</p>
    <p class="mt-1 text-base">{{ sauf }}</p>
    <p class="mt-1 text-base">{{ faire }}</p>
    <div v-if="$slots.default" class="mt-4 flex flex-col gap-3 sm:flex-row"><slot /></div>
  </section>
</template>
