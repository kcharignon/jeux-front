<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

import {
  apercuAction,
  Dessin,
  Geste,
  HAUTEUR,
  LARGEUR,
  remplirPixels,
  versCase,
  type Action,
  type Grille,
  type OutilDessin,
} from '../fonctionnalites/dessin'
import { t } from '../i18n'
import BarreOutilsDessin from './BarreOutilsDessin.vue'
import { useThemeCourant } from './themeCourant'

// La zone de dessin : le dessin d'une manche et, pour le dessinateur, de quoi le faire.
//
// Elle ne parle PAS au reseau. Elle recoit la liste des `actions` du dessin (rejouee case pour case par le moteur, docs/dessin.md)
// et EMET celles que fait le dessinateur : le parent les envoie au serveur ET les ajoute tout de suite a `actions` (echo local :
// le trait suit le doigt sans attendre le reseau). `lecture` : les devineurs voient le dessin se faire, sans barre d'outils.
//
// `actions` ne fait que grandir. Pour recommencer une feuille (autre manche, reprise complete), changer la `key` du composant.
const props = withDefaults(defineProps<{ actions: readonly unknown[]; lecture?: boolean }>(), {
  lecture: false,
})
const emit = defineEmits<{ action: [action: Action] }>()

/** Le crayon envoie ses points par morceaux, au plus 10 par seconde (le serveur en accepte 12 et 400 par manche). */
const CADENCE_MS = 100

const racine = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const theme = useThemeCourant(racine)

const outil = ref<OutilDessin>('crayon')
const couleur = ref(1)
const epaisseur = ref(1)
const plein = ref(true)

// Le moteur et le geste en cours ne sont pas reactifs : on les relit a la main pour dessiner.
let dessin = new Dessin()
let appliquees = 0
const annulables = ref(0)
let geste: Geste | null = null
let pointeur: number | null = null
let minuteur: ReturnType<typeof setInterval> | undefined
// Identifiants de trait : jamais deja pris, meme apres une reprise (chaque trait a au moins une action).
let prochainId = props.actions.length + 1
const nouvelId = () => prochainId++

let contexte: CanvasRenderingContext2D | null = null
let image: ImageData | null = null
const copie: Grille = new Uint8Array(LARGEUR * HAUTEUR)

/** Rejoue les actions que le moteur n'a pas encore vues (ou toutes, si la liste a diminue). */
function synchroniser(): void {
  if (props.actions.length < appliquees) {
    dessin = new Dessin()
    appliquees = 0
  }
  for (; appliquees < props.actions.length; appliquees++)
    dessin.appliquer(props.actions[appliquees])
  annulables.value = dessin.annulables
}

function rendre(): void {
  if (contexte === null || image === null) return
  const enCours = geste?.apercu() ?? null
  const grille = enCours === null ? dessin.grille : apercuAction(dessin.grille, enCours, copie)
  remplirPixels(grille, theme.value, image.data)
  contexte.putImageData(image, 0, 0)
}

synchroniser()
onMounted(() => {
  contexte = canvas.value?.getContext('2d') ?? null
  image = contexte?.createImageData(LARGEUR, HAUTEUR) ?? null
  rendre()
})
watch([() => props.actions, () => props.actions.length], () => {
  synchroniser()
  rendre()
})
watch(theme, rendre)
watch(
  () => props.lecture,
  (lecture) => {
    if (lecture) interrompre()
  },
)

function emettre(action: Action | null): void {
  if (action !== null) emit('action', action)
}

function caseSous(evenement: PointerEvent) {
  const zone = (canvas.value as HTMLCanvasElement).getBoundingClientRect()
  return versCase(evenement.clientX, evenement.clientY, zone)
}

function arreter(): void {
  clearInterval(minuteur)
  minuteur = undefined
  geste = null
  pointeur = null
}

/** Le geste est coupe en route : un trait deja commence est ferme, le reste est oublie. */
function interrompre(): void {
  if (geste !== null) emettre(geste.abandonner())
  arreter()
  rendre()
}

/** Garde le doigt sur la zone meme s'il en sort. Si le navigateur refuse, le geste marche quand meme, sans cette aide. */
function capturer(id: number, prendre: boolean): void {
  try {
    if (prendre) canvas.value?.setPointerCapture?.(id)
    else canvas.value?.releasePointerCapture?.(id)
  } catch {
    // Pointeur deja termine : rien a garder, rien a rendre.
  }
}

function auDebut(evenement: PointerEvent): void {
  if (props.lecture || pointeur !== null) return
  if (evenement.pointerType === 'mouse' && evenement.button !== 0) return
  evenement.preventDefault()
  pointeur = evenement.pointerId
  capturer(evenement.pointerId, true)
  geste = new Geste(
    { outil: outil.value, couleur: couleur.value, epaisseur: epaisseur.value, plein: plein.value },
    caseSous(evenement),
    nouvelId,
  )
  if (outil.value === 'crayon') {
    minuteur = setInterval(() => emettre(geste?.morceau() ?? null), CADENCE_MS)
  }
  rendre()
}

function enMouvement(evenement: PointerEvent): void {
  if (geste === null || evenement.pointerId !== pointeur) return
  // Un doigt rapide fait plus de points que d'evenements : on prend aussi ceux que le navigateur a regroupes.
  const regroupes = evenement.getCoalescedEvents?.() ?? []
  for (const point of regroupes.length > 0 ? regroupes : [evenement]) {
    emettre(geste.deplacer(caseSous(point)))
  }
  rendre()
}

function alaFin(evenement: PointerEvent): void {
  if (geste === null || evenement.pointerId !== pointeur) return
  for (const action of geste.terminer(caseSous(evenement))) emettre(action)
  capturer(evenement.pointerId, false)
  arreter()
  rendre()
}

function abandon(evenement: PointerEvent): void {
  if (geste === null || evenement.pointerId !== pointeur) return
  interrompre()
}

function annuler(): void {
  if (annulables.value > 0) emettre({ op: 'annuler' })
}

onBeforeUnmount(arreter)
</script>

<template>
  <div ref="racine" class="flex h-full min-h-0 flex-col gap-2">
    <div class="flex min-h-0 flex-1 items-center justify-center [container-type:size]">
      <canvas
        ref="canvas"
        :width="LARGEUR"
        :height="HAUTEUR"
        role="img"
        :aria-label="lecture ? t('dessin.zoneLecture') : t('dessin.zone')"
        class="aspect-[4/3] w-[min(100cqw,calc(100cqh*4/3))] rounded-carte bg-surface-douce outline-2 outline-champ-bordure select-none [-webkit-touch-callout:none] [image-rendering:pixelated]"
        :class="lecture ? '' : 'cursor-crosshair touch-none'"
        @pointerdown="auDebut"
        @pointermove="enMouvement"
        @pointerup="alaFin"
        @pointercancel="abandon"
        @lostpointercapture="abandon"
        @contextmenu.prevent
      />
    </div>
    <BarreOutilsDessin
      v-if="!lecture"
      v-model:outil="outil"
      v-model:couleur="couleur"
      v-model:epaisseur="epaisseur"
      v-model:plein="plein"
      :theme="theme"
      :peut-annuler="annulables > 0"
      @annuler="annuler"
    />
  </div>
</template>
