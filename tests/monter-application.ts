import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, type Router } from 'vue-router'

import { definirClientApi } from '../src/api/instance'
import {
  definirTempsReel,
  type FabriqueTempsReel,
} from '../src/fonctionnalites/temps-reel/instance'
import { creerQueryClient } from '../src/api/queryClient'
import App from '../src/App.vue'
import { installerSession } from '../src/fonctionnalites/session/installer'
import { useSessionStore } from '../src/fonctionnalites/session/session'
import { useSalleDirecteStore } from '../src/fonctionnalites/temps-reel/salleDirecte'
import { creerRouter } from '../src/router'
import type { StubApi } from './stub-api'

export interface ApplicationMontee {
  page: VueWrapper
  router: Router
  queryClient: QueryClient
  session: ReturnType<typeof useSessionStore>
  /** Attend que la navigation et les appels en cours soient termines. */
  attendre: () => Promise<void>
  demonter: () => void
}

/**
 * Monte l'application ENTIERE (routeur, stores, cache, session, garde) sur un faux back, a une adresse donnee :
 * c'est le « composant d'abord » de l'ADR 0007. Un appel d'API non prevu fait echouer le test.
 */
export async function monterApplication(
  stub: StubApi,
  adresse = '/',
  /** Le temps reel (un faux WebSocket) ; sans lui, la salle n'est lue que par la lecture reguliere. */
  tempsReel: FabriqueTempsReel | null = null,
): Promise<ApplicationMontee> {
  definirClientApi(stub.client)
  definirTempsReel(tempsReel)
  const pinia = createPinia()
  setActivePinia(pinia)
  const queryClient = creerQueryClient()
  // Les tests n'attendent pas les delais de nouvelle tentative.
  queryClient.setDefaultOptions({
    queries: { ...queryClient.getDefaultOptions().queries, retryDelay: 0 },
  })
  const router = creerRouter(createMemoryHistory())
  const retirerSession = installerSession({ client: stub.client, queryClient, router })
  const direct = useSalleDirecteStore()
  const page = mount(App, {
    attachTo: document.body,
    global: { plugins: [pinia, [VueQueryPlugin, { queryClient }], router] },
  })
  const attendre = async () => {
    await router.isReady()
    await flushPromises()
  }
  await router.push(adresse).catch(() => undefined)
  await attendre()
  return {
    page,
    router,
    queryClient,
    session: useSessionStore(),
    attendre,
    demonter: () => {
      retirerSession()
      direct.arreter()
      page.unmount()
      queryClient.clear()
      definirClientApi(null)
      definirTempsReel(null)
    },
  }
}
