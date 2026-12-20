<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'

// Boite de question courte (native <dialog>) : le focus va au bouton marque `data-focus-initial`, Echap ferme.
const props = defineProps<{ ouvert: boolean; titre: string }>()
const emit = defineEmits<{ fermer: [] }>()

const dialogue = ref<HTMLDialogElement | null>(null)

function synchroniser() {
  const element = dialogue.value
  if (!element) return
  if (props.ouvert && !element.open) element.showModal()
  if (!props.ouvert && element.open) element.close()
}

onMounted(synchroniser)
watch(() => props.ouvert, synchroniser)
onBeforeUnmount(() => {
  if (dialogue.value?.open) dialogue.value.close()
})
</script>

<template>
  <dialog
    ref="dialogue"
    :aria-label="titre"
    class="m-auto w-[min(92vw,26rem)] rounded-carte border-2 border-champ-bordure bg-surface p-5 text-texte backdrop:bg-black/50"
    @cancel.prevent="emit('fermer')"
    @click.self="emit('fermer')"
  >
    <h2 class="text-xl font-bold">{{ titre }}</h2>
    <div class="mt-4 flex flex-col gap-3">
      <slot />
    </div>
  </dialog>
</template>
