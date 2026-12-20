<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import DialogueChangerPseudo from '../composants/DialogueChangerPseudo.vue'
import PanneauErreur from '../composants/PanneauErreur.vue'
import UiBouton from '../composants/UiBouton.vue'
import UiChamp from '../composants/UiChamp.vue'
import UiIllustration from '../composants/UiIllustration.vue'
import { normaliserCodeSalle } from '../fonctionnalites/salle/code'
import { useCreerSalleMutation } from '../fonctionnalites/salle/requetes'
import { useMoiRequete } from '../fonctionnalites/session/requetes'
import { t } from '../i18n'

// Accueil : une decision (creer ma salle) et, dessous, une autre (rejoindre avec un code). Un seul bouton principal.
// Rejoindre ne fait qu'ouvrir `/salle/<code>` : une seule porte d'entree, la meme que le lien d'invitation.
const router = useRouter()
const moi = useMoiRequete()
const creation = useCreerSalleMutation()
const saisie = ref('')
const renommage = ref(false)

// Verrou pose tout de suite : un double toucher n'ouvre qu'une salle.
let enVol = false
async function creer() {
  if (enVol) return
  enVol = true
  try {
    const salle = await creation.mutateAsync()
    await router.replace({ path: `/salle/${salle.code}` })
  } catch {
    // L'erreur est lue sur la mutation (panneau avec « Reessayer »).
  } finally {
    enVol = false
  }
}

function rejoindre() {
  const code = normaliserCodeSalle(saisie.value)
  if (code === '') return
  void router.replace({ path: `/salle/${code}` })
}
</script>

<template>
  <main class="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-5 px-5 py-6">
    <UiIllustration nom="heros" class="mx-auto w-full max-w-[11rem]" />
    <div v-if="moi.data.value" class="flex flex-col items-start gap-1">
      <h1 class="text-3xl font-bold [overflow-wrap:anywhere]">
        {{ t('accueil.salut') }} <bdi>{{ moi.data.value.pseudo }}</bdi>
      </h1>
      <button
        type="button"
        class="min-h-11 cursor-pointer text-base text-doux underline decoration-2 underline-offset-4"
        @click="renommage = true"
      >
        {{ t('pseudo.changer') }}
      </button>
    </div>
    <PanneauErreur
      v-if="creation.isError.value"
      :erreur="creation.error.value"
      :occupe="creation.isPending.value"
      variante="secondaire"
      @reessayer="creer"
    />
    <UiBouton :chargement="creation.isPending.value" @click="creer">
      {{ creation.isPending.value ? t('accueil.creation') : t('accueil.creer') }}
    </UiBouton>
    <form class="flex flex-col gap-3" novalidate @submit.prevent="rejoindre">
      <UiChamp
        v-model="saisie"
        :etiquette="t('accueil.codeEtiquette')"
        class="uppercase"
        autocomplete="off"
        autocapitalize="characters"
        autocorrect="off"
        spellcheck="false"
        enterkeyhint="go"
        maxlength="12"
      />
      <UiBouton type="submit" variante="secondaire">{{ t('accueil.codeRejoindre') }}</UiBouton>
    </form>
    <DialogueChangerPseudo
      v-if="moi.data.value"
      :ouvert="renommage"
      :pseudo-actuel="moi.data.value.pseudo"
      @fermer="renommage = false"
    />
  </main>
</template>
