import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { initSession } from './lib/session'
import './styles.css'

// Depois de uma atualização do site, quem estava com a página aberta (ou com
// ela guardada no navegador) pede arquivos que não existem mais e a tela abre
// sem estilo ou quebrada. Nesse caso recarrega uma vez pra pegar a versão nova.
const RELOAD_KEY = 'gg-recarregou-versao'
function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0)
    if (Date.now() - last < 60000) return   // já tentou agora há pouco: não fica em loop
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch { /* sem armazenamento: recarrega mesmo assim */ }
  window.location.reload()
}
window.addEventListener('vite:preloadError', (e) => { e.preventDefault(); reloadOnce() })

initSession().then(() => {
  createApp(App).use(router).mount('#app')
})
