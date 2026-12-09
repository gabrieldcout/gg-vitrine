<script setup>
// Aviso de novidade no topo do painel. Cada novidade tem um id: quem fecha
// não vê mais aquela (lembrado neste aparelho). Pra anunciar outra coisa,
// troque o id e o texto.
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import Icon from '@/components/Icon.vue'

const props = defineProps({ kind: { type: String, default: 'agenda' } })
const route = useRoute()

const NEWS_ID = 'novidade-2026-12-impressora'
const DOWNLOAD_URL = 'https://github.com/gabrieldcout/gg-vitrine/releases/latest/download/GG-Impressora-Instalador.exe'

const read = () => { try { return localStorage.getItem(NEWS_ID) === '1' } catch { return false } }
const closed = ref(read())
function close() {
  closed.value = true
  try { localStorage.setItem(NEWS_ID, '1') } catch { /* sem armazenamento local */ }
}

// Só pra loja de cardápio, e não em cima da própria tela de Impressão.
const show = computed(() => !closed.value && props.kind === 'cardapio' && route.path !== '/painel/impressao')
</script>

<template>
  <section v-if="show" class="news card">
    <button type="button" class="news-close" aria-label="Fechar novidade" @click="close">×</button>
    <div class="news-ico"><Icon name="printer" /></div>
    <div class="news-body">
      <span class="news-tag">Novidade</span>
      <h2>Agora a comanda imprime sozinha 🖨️</h2>
      <p>Chegou o <strong>GG Impressora</strong>, um programa pro computador do balcão. Você aceita o pedido e a comanda já sai na impressora, sem abrir janela e sem precisar deixar o painel aberto.</p>
      <ul>
        <li><strong>Som e aviso</strong> quando chega pedido, tocando até você aceitar</li>
        <li><strong>Aceitar ou recusar</strong> o pedido direto no programa</li>
        <li>Prefere sem clicar em nada? Ligue o <strong>aceite automático</strong> e todo pedido imprime assim que chega</li>
        <li>Cliente pediu pra acrescentar algo? Use o botão <strong>Editar</strong> no pedido: o total é recalculado e a comanda sai marcada como ALTERADO</li>
      </ul>
      <div class="news-actions">
        <a class="btn small" :href="DOWNLOAD_URL" @click="close"><Icon name="monitor" />Baixar GG Impressora (Windows)</a>
        <RouterLink class="btn small secondary" to="/painel/impressao" @click="close">Ver como configurar</RouterLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.news { position: relative; display: flex; gap: 14px; margin-bottom: 18px; border-color: var(--brand); box-shadow: 0 0 28px var(--brand-soft); }
.news-ico { width: 44px; height: 44px; flex-shrink: 0; border-radius: 12px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand-ink); }
.news-ico :deep(svg) { width: 22px; height: 22px; }
.news-body { flex: 1; min-width: 0; padding-right: 22px; }
.news-tag { display: inline-block; font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--brand-ink); }
.news h2 { margin: 2px 0 6px; font-size: 1.1rem; }
.news p { margin: 0 0 8px; color: var(--silver); font-size: 0.92rem; }
.news ul { margin: 0 0 12px; padding-left: 18px; display: grid; gap: 4px; font-size: 0.88rem; color: var(--silver); }
.news-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.news-actions .btn :deep(svg) { width: 15px; height: 15px; }
.news-close { position: absolute; top: 8px; right: 10px; width: 30px; height: 30px; border-radius: 50%; border: 0; background: transparent; color: var(--muted); font-size: 1.4rem; line-height: 1; cursor: pointer; }
.news-close:hover { color: var(--text); background: var(--surface); }
@media (max-width: 640px) { .news-ico { display: none; } }
</style>
