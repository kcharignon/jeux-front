<script setup lang="ts">
import { useChangerPseudoMutation } from '../fonctionnalites/session/changerPseudo'
import { t } from '../i18n'
import PseudoFormulaire from './PseudoFormulaire.vue'
import UiBouton from './UiBouton.vue'
import UiDialogue from './UiDialogue.vue'

// « Changer de pseudo » : un petit dialogue, le pseudo actuel deja ecrit, un seul bouton principal. Le formulaire est
// recree a chaque ouverture (champ rempli, erreur effacee). Un pseudo identique a l'actuel ferme sans rien appeler.
const props = defineProps<{ ouvert: boolean; pseudoActuel: string }>()
const emit = defineEmits<{ fermer: []; change: [] }>()

const changement = useChangerPseudoMutation()

// Verrou pose tout de suite : un double toucher n'envoie qu'une requete.
let enVol = false
function valider(pseudo: string) {
  if (enVol) return
  if (pseudo === props.pseudoActuel) {
    emit('fermer')
    return
  }
  enVol = true
  changement.mutate(pseudo, {
    onSuccess: () => {
      emit('change')
      emit('fermer')
    },
    onSettled: () => {
      enVol = false
    },
  })
}

function fermer() {
  changement.reset()
  emit('fermer')
}
</script>

<template>
  <UiDialogue :ouvert="ouvert" :titre="t('changerPseudo.titre')" @fermer="fermer">
    <PseudoFormulaire
      v-if="ouvert"
      :pseudo-initial="pseudoActuel"
      :etiquette-bouton="t('changerPseudo.enregistrer')"
      :occupe="changement.isPending.value"
      :erreur="changement.error.value"
      contexte="changement"
      focaliser
      @valider="valider"
    />
    <UiBouton variante="discret" @click="fermer">{{ t('changerPseudo.annuler') }}</UiBouton>
  </UiDialogue>
</template>
