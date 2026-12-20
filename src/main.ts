import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from './App.vue'
import { creerRouter } from './router'
import './styles/main.css'

createApp(App).use(createPinia()).use(VueQueryPlugin).use(creerRouter()).mount('#app')
