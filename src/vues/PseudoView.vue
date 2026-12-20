<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import PseudoFormulaire from '../composants/PseudoFormulaire.vue'
import UiIllustration from '../composants/UiIllustration.vue'
import UiMessage from '../composants/UiMessage.vue'
import { ErreurApi } from '../api/erreurs'
import { codeDuCheminRetour, nettoyerCheminRetour } from '../fonctionnalites/session/cheminRetour'
import { useCreerJoueurMutation } from '../fonctionnalites/session/requetes'
import { useSessionStore } from '../fonctionnalites/session/session'
import { lireDernierPseudo } from '../fonctionnalites/session/stockage'
import { t } from '../i18n'
import { texteErreur } from '../i18n/erreurs'

// Premier passage, ou retour apres une fin de session : « Choisis ton pseudo ». Un geste, puis on va la ou on voulait aller.
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const creation = useCreerJoueurMutation()

const retour = computed(() => nettoyerCheminRetour(route.query.retour))
const codeInvite = computed(() => codeDuCheminRetour(retour.value))
const pseudoInitial = lireDernierPseudo()
const texteFinDeSession = texteErreur(new ErreurApi('NON_AUTHENTIFIE', 401))

// Verrou pose tout de suite : un double toucher (deux evenements dans le meme instant) n'envoie qu'une requete.
let enVol = false
function valider(pseudo: string) {
  if (enVol) return
  enVol = true
  creation.mutate(pseudo, {
    onSuccess: () => router.replace(retour.value),
    onSettled: () => {
      enVol = false
    },
  })
}
</script>

<template>
  <main class="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 py-6">
    <!-- Sur une erreur, le decor s'efface : le message et le bouton principal restent visibles sans defiler (360 x 640). -->
    <UiIllustration
      v-if="!creation.isError.value"
      nom="heros"
      class="mx-auto w-full max-w-[16rem]"
    />
    <UiMessage v-if="session.sessionExpiree" role="status" ton="info" v-bind="texteFinDeSession" />
    <h1 class="text-3xl font-bold">{{ t('pseudo.titre') }}</h1>
    <p v-if="codeInvite" class="text-doux">{{ t('pseudo.invite', { code: codeInvite }) }}</p>
    <PseudoFormulaire
      :pseudo-initial="pseudoInitial"
      :etiquette-bouton="codeInvite ? t('pseudo.rejoindre') : t('pseudo.continuer')"
      :occupe="creation.isPending.value"
      :erreur="creation.error.value"
      @valider="valider"
    />
  </main>
</template>
