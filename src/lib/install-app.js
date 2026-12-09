import { ref } from 'vue'

// Painel como aplicativo no computador (PWA): abre numa janela própria, com
// ícone na área de trabalho e na barra de tarefas, sem barra de endereço.
// O manifesto só entra nas telas do painel e de login, assim quem abre a
// vitrine (o cliente) nunca vê o "instalar app".

const MANIFEST = '/painel.webmanifest'

export const canInstall = ref(false)   // navegador ofereceu a instalação (Chrome/Edge)
export const runningAsApp = ref(
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true),
)

let deferred = null
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()   // sem a barrinha automática; o botão é nosso
    deferred = e
    canInstall.value = true
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    canInstall.value = false
  })
}

// Chamado a cada troca de rota.
export function syncManifest(path) {
  const want = path.startsWith('/painel') || path === '/entrar'
  let link = document.querySelector('link[rel="manifest"]')
  if (want && !link) {
    link = document.createElement('link')
    link.rel = 'manifest'
    link.href = MANIFEST
    document.head.appendChild(link)
  } else if (!want && link) {
    link.remove()
  }
}

// Abre a janela "Instalar app?" do navegador. Devolve true se instalou.
export async function installApp() {
  if (!deferred) return false
  deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  canInstall.value = false
  return outcome === 'accepted'
}
