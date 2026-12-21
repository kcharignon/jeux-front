<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'

import type { Jeu, JoueurDansSalle } from '../api/types'
import { ErreurApi, estCodeErreur } from '../api/erreurs'
import type { Action } from '../fonctionnalites/dessin'
import { regleDeLancement } from '../fonctionnalites/jeu/lancement'
import {
  fusionnerPseudos,
  mesTentatives,
  pseudoDe,
  texteDAnnonce,
} from '../fonctionnalites/jeu/partie'
import { explicationDeLancement } from '../fonctionnalites/jeu/texte'
import type { EtatPartie } from '../fonctionnalites/temps-reel/suiviPartie'
import { t } from '../i18n'
import { texteErreur } from '../i18n/erreurs'
import CompteARebours from './CompteARebours.vue'
import JoueursDePartie from './JoueursDePartie.vue'
import PanneauErreur from './PanneauErreur.vue'
import PartieChoix from './PartieChoix.vue'
import PartieClassement from './PartieClassement.vue'
import PartieDessin from './PartieDessin.vue'
import PartieRevelation from './PartieRevelation.vue'
import UiBouton from './UiBouton.vue'
import UiMessage from './UiMessage.vue'

// L'ecran de jeu : « Dessine des mots » selon la phase et le role que dit la VUE du serveur, jamais selon ce que le front
// croit. Il n'a aucune regle de jeu : il montre ce qu'on lui donne et remonte ce que le joueur fait.
//   choix       le dessinateur touche un mot, les autres attendent
//   dessin      le dessinateur dessine, les devineurs regardent et proposent, les spectateurs regardent
//   revelation  le mot, les points de ce dessin, le classement du moment
//   fin         le classement ; « Rejouer » (hote) quand la salle est libre, « Retour a la salle » pour tous
const props = defineProps<{
  /** Nom du jeu a montrer. */
  nom: string
  /** Le jeu dans le catalogue (ses bornes de joueurs), `undefined` s'il n'est pas connu. */
  jeu: Jeu | undefined
  /** La salle est libre : la partie est finie (la derniere vue, si on l'a, reste a l'ecran). */
  fin: boolean
  hote: boolean
  /** Les joueurs de la salle (pseudos, et qui je suis). */
  joueurs: readonly JoueurDansSalle[]
  /** Suivi de la partie (`null` : pas encore). */
  partie: EtatPartie | null
  /** La ligne est coupee : « On te reconnecte… ». */
  reconnexion: boolean
  /** Erreur du dernier « Rejouer ». */
  erreur: unknown
  occupe: boolean
}>()
const emit = defineEmits<{
  rejouer: []
  retour: []
  choisir: [mot: string]
  deviner: [texte: string]
  dessiner: [action: Action]
}>()

const nombreDeJoueurs = computed(() => props.joueurs.length)
const regle = computed(() =>
  props.jeu === undefined ? 'ok' : regleDeLancement(props.jeu, nombreDeJoueurs.value),
)
const explication = computed(() =>
  props.jeu === undefined ? null : explicationDeLancement(props.jeu, regle.value),
)

const vue = computed(() => props.partie?.vue ?? null)
const moi = computed(() => props.joueurs.find((joueur) => joueur.estMoi)?.id ?? null)

// Un joueur parti disparait de la salle, mais son pseudo reste dans le classement et dans les annonces.
const pseudos = ref<ReadonlyMap<string, string>>(new Map())
watch(
  () => props.joueurs,
  (joueurs) => (pseudos.value = fusionnerPseudos(pseudos.value, joueurs)),
  { immediate: true, deep: true },
)

const phase = computed(() => (props.fin ? 'fin' : (vue.value?.phase ?? null)))
const perdue = computed(() => props.partie?.statut === 'perdue')

const titre = computed(() => {
  const v = vue.value
  if (phase.value === 'fin') return t('jeu.finie')
  if (v === null) return perdue.value ? props.nom : t('partie.rejointe')
  if (v.phase === 'choix')
    return v.role === 'dessinateur'
      ? t('partie.choisis')
      : t('partie.choisit', { pseudo: pseudoDe(pseudos.value, v.dessinateur) })
  if (v.phase === 'dessin') {
    if (v.role === 'dessinateur') return t('partie.dessine', { mot: v.mot ?? '' })
    return v.role === 'spectateur' ? t('partie.regarde') : t('partie.trouve')
  }
  return t('partie.cetait', { mot: v.mot ?? '' })
})

// Le mot touche, en attente du serveur ; il redevient libre si le serveur refuse ou si la phase change.
const motEnvoye = ref<string | null>(null)
watch(
  () => [vue.value?.phase, vue.value?.manche, props.partie?.refus?.n],
  () => (motEnvoye.value = null),
)
function choisir(mot: string) {
  if (motEnvoye.value !== null) return
  motEnvoye.value = mot
  emit('choisir', mot)
}

const refus = computed(() => {
  const dernier = props.partie?.refus
  if (!dernier) return null
  return texteErreur(new ErreurApi(estCodeErreur(dernier.code) ? dernier.code : 'INCONNU', 0)).passe
})
// Les annonces du jeu, pour le lecteur d'ecran seulement (les autres les voient dans les pastilles et la liste)
const annonces = computed(() =>
  (props.partie?.annonces ?? [])
    .slice(-3)
    .map((annonce) => ({ n: annonce.n, texte: texteDAnnonce(annonce, pseudos.value, moi.value) }))
    .filter((annonce) => annonce.texte !== ''),
)
const tentatives = computed(() =>
  props.partie?.vue ? mesTentatives(props.partie.vue, props.partie.tentativesEnAttente) : [],
)
// Le classement n'existe que dans la vue de la fin (le gabarit ne le montre qu'a la phase `fin`)
const classement = computed(() => vue.value?.classement ?? null)

const dessin = computed(() => phase.value === 'dessin')
const titreRef = ref<HTMLElement | null>(null)
onMounted(() => titreRef.value?.focus())
// La fin de partie change l'ecran sous les yeux du joueur : le focus suit le titre, le lecteur d'ecran l'annonce. Les autres
// changements de phase NE deplacent PAS le focus (on est peut-etre en train de taper une proposition).
watch(
  () => props.fin,
  async () => {
    await nextTick()
    titreRef.value?.focus()
  },
)
</script>

<template>
  <main
    class="mx-auto flex w-full max-w-md flex-col gap-3 px-3 py-3 sm:max-w-xl"
    :class="dessin ? 'h-dvh' : 'min-h-dvh'"
  >
    <p
      v-if="reconnexion"
      role="status"
      class="rounded-carte bg-surface-douce px-3 py-2 text-center text-sm font-bold"
    >
      {{ t('salle.reconnexion') }}
    </p>

    <header class="flex min-h-11 items-center gap-2">
      <button
        v-if="phase !== 'fin'"
        type="button"
        class="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bouton border-2 border-champ-bordure bg-surface hover:bg-surface-douce"
        @click="emit('retour')"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          class="size-6"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="m15 5-7 7 7 7" />
        </svg>
        <span class="sr-only">{{ t('jeu.retour') }}</span>
      </button>
      <p v-if="vue && phase !== 'fin'" class="text-sm font-bold text-doux">
        {{ t('partie.numero', { n: Math.min(vue.manche, vue.manches), m: vue.manches }) }}
      </p>
      <CompteARebours v-if="phase !== 'fin' && partie" class="ml-auto" :fin="partie.finLocaleMs" />
    </header>

    <h1
      ref="titreRef"
      tabindex="-1"
      aria-live="polite"
      aria-atomic="true"
      class="text-2xl font-bold outline-none [overflow-wrap:anywhere]"
    >
      {{ titre }}
    </h1>

    <UiMessage v-if="perdue && !fin" v-bind="texteErreur(new ErreurApi('PARTIE_INTROUVABLE', 404))">
      <UiBouton @click="emit('retour')">{{ t('jeu.retour') }}</UiBouton>
    </UiMessage>

    <template v-else-if="vue !== null || fin">
      <JoueursDePartie
        v-if="vue && phase !== 'fin'"
        :joueurs="vue.joueurs"
        :pseudos="pseudos"
        :moi="moi"
        :dessinateur="vue.dessinateur"
      />

      <PartieChoix
        v-if="phase === 'choix' && vue"
        :propositions="vue.propositions"
        :choisi="motEnvoye"
        @choisir="choisir"
      />
      <p v-if="phase === 'choix' && vue && vue.propositions === null" class="text-doux">
        {{ t('partie.choisitAide') }}
      </p>

      <PartieDessin
        v-else-if="phase === 'dessin' && vue && partie"
        :vue="vue"
        :actions="partie.actions"
        :feuille="partie.feuille"
        :tentatives="tentatives"
        :refus="refus"
        :hors="reconnexion"
        @dessiner="emit('dessiner', $event)"
        @deviner="emit('deviner', $event)"
      />

      <PartieRevelation
        v-else-if="phase === 'revelation' && vue"
        :vue="vue"
        :pseudos="pseudos"
        :moi="moi"
      />

      <template v-else-if="phase === 'fin'">
        <PartieClassement
          v-if="classement"
          :classement="classement"
          :pseudos="pseudos"
          :moi="moi"
        />
        <template v-if="fin">
          <p v-if="!hote" class="text-lg">{{ t('jeu.hotePeutRelancer') }}</p>
          <template v-else>
            <UiBouton
              :variante="regle === 'ok' ? 'primaire' : 'secondaire'"
              :desactive="regle !== 'ok'"
              :chargement="occupe"
              :aria-describedby="explication ? 'explication-rejouer' : undefined"
              @click="emit('rejouer')"
            >
              {{ t('jeu.rejouer') }}
            </UiBouton>
            <p v-if="explication" id="explication-rejouer" class="text-sm">{{ explication }}</p>
          </template>
          <PanneauErreur
            v-if="erreur"
            :erreur="erreur"
            :occupe="occupe"
            variante="secondaire"
            @reessayer="emit('rejouer')"
          />
        </template>
        <UiBouton
          :variante="fin && hote && regle === 'ok' ? 'secondaire' : 'primaire'"
          @click="emit('retour')"
        >
          {{ t('jeu.retour') }}
        </UiBouton>
      </template>
    </template>

    <div class="sr-only" role="status" aria-live="polite">
      <p v-for="annonce in annonces" :key="annonce.n">{{ annonce.texte }}</p>
    </div>
  </main>
</template>
