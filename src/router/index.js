import { captureReferral } from '@/lib/referral'
import { syncManifest } from '@/lib/install-app'
import { createRouter, createWebHistory } from 'vue-router'
import { session, isPlatformAdmin } from '@/lib/session'

const routes = [
  { path: '/', component: () => import('@/views/Landing.vue') },
  { path: '/entrar', component: () => import('@/views/auth/Login.vue') },
  { path: '/cadastro', component: () => import('@/views/auth/Signup.vue') },
  { path: '/termos', component: () => import('@/views/legal/Terms.vue') },
  { path: '/privacidade', component: () => import('@/views/legal/Privacy.vue') },
  {
    path: '/painel',
    component: () => import('@/views/panel/PanelLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', component: () => import('@/views/panel/Agenda.vue') },
      { path: 'servicos', component: () => import('@/views/panel/Services.vue') },
      { path: 'profissionais', component: () => import('@/views/panel/Professionals.vue') },
      { path: 'horarios', component: () => import('@/views/panel/Hours.vue') },
      { path: 'clientes', component: () => import('@/views/panel/Customers.vue') },
      { path: 'bloqueios', component: () => import('@/views/panel/TimeOff.vue') },
      { path: 'financeiro', component: () => import('@/views/panel/Dashboard.vue') },
      { path: 'pedidos', component: () => import('@/views/panel/Orders.vue') },
      { path: 'fila', component: () => import('@/views/panel/Queue.vue') },
      { path: 'cardapio', component: () => import('@/views/panel/Menu.vue') },
      { path: 'funcionamento', component: () => import('@/views/panel/Store.vue') },
      { path: 'impressao', component: () => import('@/views/panel/Printing.vue') },
      { path: 'galeria', component: () => import('@/views/panel/Gallery.vue') },
      { path: 'avaliacoes', component: () => import('@/views/panel/Reviews.vue') },
      { path: 'fidelidade', component: () => import('@/views/panel/Loyalty.vue') },
      { path: 'cupons', component: () => import('@/views/panel/Coupons.vue') },
      { path: 'promocao', component: () => import('@/views/panel/Promo.vue') },
      { path: 'visitas', component: () => import('@/views/panel/Visits.vue') },
      { path: 'lembretes', component: () => import('@/views/panel/Reminders.vue') },
      { path: 'divulgar', component: () => import('@/views/panel/Share.vue') },
      { path: 'perfil', component: () => import('@/views/panel/Profile.vue') },
      { path: 'indique', component: () => import('@/views/panel/Referral.vue') },
      { path: 'assinatura', component: () => import('@/views/panel/Subscription.vue') },
      { path: 'comecar', component: () => import('@/views/panel/Onboarding.vue') },
      { path: 'tutorial', component: () => import('@/views/panel/Tutorial.vue') },
    ],
  },
  {
    path: '/admin',
    component: () => import('@/views/admin/AdminLayout.vue'),
    meta: { requiresAuth: true, requiresAdmin: true },
    children: [
      { path: '', component: () => import('@/views/admin/Overview.vue') },
      { path: 'empresas', component: () => import('@/views/admin/Businesses.vue') },
    ],
  },
  // Pré-visualização da vitrine com dados de exemplo (só em desenvolvimento).
  ...(import.meta.env.DEV ? [{ path: '/dev/vitrine', component: () => import('@/views/public/DevPreview.vue') }] : []),
  // Página pública de cada estabelecimento: precisa ser a última rota.
  { path: '/:slug', component: () => import('@/views/public/PublicPage.vue') },
]

// Site de demonstração (build com VITE_DEMO=gb): só a vitrine de exemplo, sem banco.
const DEMO = import.meta.env.VITE_DEMO
const demoRoutes = [{ path: '/:any(.*)*', component: () => import('@/views/public/DevPreview.vue'), props: { tipo: DEMO } }]

const router = createRouter({
  history: createWebHistory(),
  routes: DEMO ? demoRoutes : routes,
  scrollBehavior: (to) => (to.hash ? { el: to.hash, behavior: 'smooth' } : { top: 0 }),
})

router.beforeEach(async (to) => {
  if (to.query.indique) captureReferral(to.query)
  if (to.meta.requiresAuth && !session.user) {
    return { path: '/entrar', query: { redirect: to.fullPath } }
  }
  if (to.meta.requiresAdmin && !(await isPlatformAdmin())) {
    return '/painel'
  }
})

router.afterEach((to) => syncManifest(to.path))

// Tela que não carregou porque o site foi atualizado: recarrega uma vez.
router.onError((err) => {
  if (/dynamically imported module|Importing a module script failed|Failed to fetch|Unable to preload CSS/i.test(String(err?.message))) {
    window.dispatchEvent(new Event('vite:preloadError'))
  }
})

export default router
