import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp } from 'vue'

import { creerQueryClient } from './api/queryClient'
import { clientApi } from './api/instance'
import App from './App.vue'
import { installerSession } from './fonctionnalites/session/installer'
import { creerRouter } from './router'
import './styles/main.css'

const queryClient = creerQueryClient()
const router = creerRouter()

const app = createApp(App).use(createPinia()).use(VueQueryPlugin, { queryClient })
// La session se branche AVANT le routeur : la garde doit exister quand la premiere navigation commence.
installerSession({ client: clientApi(), queryClient, router })
app.use(router).mount('#app')
