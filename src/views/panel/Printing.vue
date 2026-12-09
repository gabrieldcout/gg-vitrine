<script setup>
import { computed } from 'vue'
import { useBusiness } from '@/lib/business'
import { formatTime } from '@/lib/format'
import { autoPrintOn, lastCheck, lastPrinted, setAutoPrint, queuePrint, printWhen, setPrintWhen } from '@/lib/auto-print'
import Icon from '@/components/Icon.vue'
import { toast } from '@/lib/toast'
import { canInstall, runningAsApp, installApp } from '@/lib/install-app'

// Instalador do programa (pasta desktop/), publicado nas releases do GitHub.
const DOWNLOAD_URL = 'https://github.com/gabrieldcout/gg-vitrine/releases/latest/download/GG-Impressora-Instalador.exe'

async function install() {
  if (await installApp()) toast('Pronto! O painel ganhou um ícone na área de trabalho.')
}

const biz = useBusiness()
const tz = computed(() => biz.business.timezone)

async function changeWhen(e) {
  await setPrintWhen(e.target.value, biz.business)
  toast('Pronto, salvo neste computador.')
}

async function toggle() {
  const on = !autoPrintOn.value
  await setAutoPrint(on, biz.business)
  toast(on ? 'Impressão automática ligada neste computador.' : 'Impressão automática desligada neste computador.')
}

// Comanda de exemplo: se aparecer a janela "Imprimir", o Chrome não está
// aberto pelo atalho com --kiosk-printing.
function testPrint() {
  const now = new Date().toISOString()
  queuePrint({
    number: 'TESTE', created_at: now, customer_name: 'Cliente de teste', phone: '(00) 00000-0000',
    mode: 'retirada', subtotal: 25, delivery_fee: 0, discount: 0, total: 25, payment: 'Pix',
    order_items: [{ qty: 1, name: 'Produto de teste', total: 25 }],
    notes: 'Comanda de teste: se saiu sem perguntar nada, está tudo certo.',
  }, biz.business)
}

const isChrome = /Chrome\//.test(navigator.userAgent) && !/Edg\//.test(navigator.userAgent)
</script>

<template>
  <div class="page-header">
    <div>
      <p class="eyebrow">Loja</p>
      <h1>Impressão</h1>
      <p class="muted">Configure o computador do balcão pra imprimir a comanda sozinho quando chegar pedido novo pelo site. Sem pedido, não imprime nada.</p>
    </div>
  </div>

  <div class="pr-status card" :class="{ on: autoPrintOn }">
    <div class="pr-ico"><Icon name="printer" /></div>
    <div class="pr-status-text">
      <strong>{{ autoPrintOn ? 'Impressão automática ligada neste computador' : 'Impressão automática desligada neste computador' }}</strong>
      <small class="muted">
        <template v-if="autoPrintOn">
          Confere a cada 15 segundos, com qualquer tela do painel aberta. Imprime {{ printWhen === 'aceitar' ? 'quando o pedido é aceito' : 'assim que o pedido chega' }}.
          <template v-if="lastCheck"> Última conferência às {{ formatTime(lastCheck, tz) }}.</template>
          <template v-if="lastPrinted"> Último impresso: pedido #{{ lastPrinted.number }} às {{ formatTime(lastPrinted.at, tz) }}.</template>
        </template>
        <template v-else>Ligue só no computador que tem a impressora. No celular, deixe desligado.</template>
      </small>
    </div>
    <button type="button" class="btn" :class="{ secondary: autoPrintOn }" @click="toggle">
      <Icon :name="autoPrintOn ? 'ban' : 'check'" />{{ autoPrintOn ? 'Desligar' : 'Ligar' }}
    </button>
  </div>

  <div v-if="autoPrintOn" class="card pr-when">
    <label for="pr-when"><strong>Quando imprimir</strong></label>
    <select id="pr-when" :value="printWhen" @change="changeWhen">
      <option value="aceitar">Quando a loja aceitar o pedido</option>
      <option value="chegar">Assim que o pedido chegar</option>
    </select>
    <small class="muted">Com o aceite automático ligado, o pedido já chega aceito e sai na hora.</small>
  </div>

  <section class="card pr-section pr-app">
    <h2>Programa GG Impressora <span class="badge green">recomendado</span></h2>
    <p class="muted">Igual aos sistemas de delivery: um programa pro Windows que fica perto do relógio e imprime a comanda sozinho, direto na impressora. Não precisa deixar o painel aberto nem mexer no atalho do Chrome.</p>
    <ol>
      <li>Baixe e abra o instalador no computador que tem a impressora. Se aparecer <em>"O Windows protegeu o computador"</em>, clique em <strong>Mais informações › Executar assim mesmo</strong>.</li>
      <li>Entre com o mesmo e-mail e senha do painel.</li>
      <li>Escolha a impressora e quando imprimir (<strong>quando aceitar o pedido</strong> ou <strong>assim que chegar</strong>) e imprima a comanda de teste.</li>
    </ol>
    <a class="btn" :href="DOWNLOAD_URL"><Icon name="monitor" />Baixar GG Impressora (Windows)</a>
    <p class="muted pr-note">Usando o programa, deixe a <strong>impressão automática do painel desligada</strong> (botão lá em cima), senão sai a comanda duas vezes. Os passos abaixo são só pra quem prefere imprimir pelo navegador.</p>
  </section>

  <section class="card pr-section">
    <h2>1. Imprimir sem a janela "Imprimir?"</h2>
    <p class="muted">Por segurança, o navegador sempre pergunta antes de imprimir. Pra comanda sair direto:</p>
    <ol>
      <li>Deixe a impressora da comanda como <strong>impressora padrão</strong> do Windows (Configurações › Impressoras).</li>
      <li>Clique com o botão direito no atalho do <strong>Google Chrome</strong> na área de trabalho › <strong>Propriedades</strong>.</li>
      <li>No campo <strong>Destino</strong>, depois das aspas, coloque um espaço e <code>--kiosk-printing</code>. Fica assim:<br>
        <code class="pr-code">"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk-printing</code></li>
      <li>Clique em <strong>OK</strong>. Feche o Chrome <strong>por completo</strong> (veja o item 2 abaixo) e abra de novo <strong>por esse atalho</strong>.</li>
    </ol>
  </section>

  <section class="card pr-section">
    <h2>2. Ainda pergunta antes de imprimir?</h2>
    <ul>
      <li><strong>O Chrome não fechou de verdade.</strong> Ele fica rodando escondido perto do relógio. Clique na setinha ˄ ao lado do relógio do Windows; se tiver o ícone do Chrome, botão direito › <strong>Sair</strong>. Pra não acontecer mais: no Chrome, Configurações › Sistema › desligue <em>"Continuar executando apps em segundo plano"</em>.</li>
      <li><strong>Abriu por outro atalho</strong> (barra de tarefas, menu Iniciar). Só o atalho que você editou tem a opção. Fixe esse atalho na barra de tarefas e use sempre ele.</li>
      <li><strong>Pra conferir:</strong> digite <code>chrome://version</code> na barra de endereço. Na linha <em>Linha de comando</em> tem que aparecer <code>--kiosk-printing</code>.</li>
      <li v-if="!isChrome"><strong>Você não está no Google Chrome agora.</strong> O passo a passo acima é pro Chrome.</li>
    </ul>
  </section>

  <section class="card pr-section">
    <h2>3. Teste</h2>
    <p class="muted">Imprime uma comanda de exemplo. Se saiu direto na impressora, está pronto. Se apareceu a janela de impressão, volte no item 2.</p>
    <button type="button" class="btn secondary" @click="testPrint"><Icon name="printer" />Imprimir comanda de teste</button>
  </section>

  <section class="card pr-section">
    <h2>4. Painel como aplicativo no computador <small class="muted">(opcional)</small></h2>
    <template v-if="runningAsApp">
      <p class="muted">Você já está usando o painel como aplicativo neste computador.</p>
    </template>
    <template v-else>
      <p class="muted">Instala o painel com ícone na área de trabalho e na barra de tarefas. Abre numa janela só dele, sem barra de endereço e sem misturar com outras abas. Só o painel da loja; a vitrine dos clientes continua no link de sempre.</p>
      <button v-if="canInstall" type="button" class="btn" @click="install"><Icon name="monitor" />Instalar no computador</button>
      <ul v-else>
        <li><strong>Chrome:</strong> no ícone <strong>⊕</strong> do lado direito da barra de endereço, ou menu <strong>⋮</strong> › Transmitir, salvar e compartilhar › <strong>Instalar página como app</strong>.</li>
        <li><strong>Edge:</strong> menu <strong>⋯</strong> › Aplicativos › <strong>Instalar este site como aplicativo</strong>.</li>
      </ul>
    </template>
    <p class="muted pr-note">Pra impressão sair direto pelo aplicativo: botão direito no ícone <strong>GG Painel</strong> da área de trabalho › Propriedades, e no fim do <strong>Destino</strong> coloque um espaço e <code>--kiosk-printing</code> (igual ao item 1). Com o Chrome todo fechado, abra sempre por esse ícone.</p>
  </section>

  <section class="card pr-section">
    <h2>No dia a dia</h2>
    <ul>
      <li>Deixe o painel aberto no Chrome do balcão (qualquer tela do painel serve). Pode usar outros programas por cima, mas <strong>não minimize nem feche</strong> a janela do painel.</li>
      <li>Se o computador ficou desligado, os pedidos dos últimos 10 minutos saem assim que o painel abrir. Pedido já impresso não sai de novo.</li>
      <li>Venda lançada à mão no painel não sai sozinha; use o botão <strong>Imprimir</strong> do pedido.</li>
    </ul>
  </section>
</template>

<style scoped>
.pr-status { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; border-left: 3px solid var(--border); }
.pr-status.on { border-left-color: var(--success); }
.pr-ico { width: 44px; height: 44px; flex-shrink: 0; border-radius: 12px; display: grid; place-items: center; background: var(--surface); color: var(--silver); }
.pr-status.on .pr-ico { color: var(--success); }
.pr-ico :deep(svg) { width: 22px; height: 22px; }
.pr-status-text { flex: 1; min-width: 0; }
.pr-status-text strong { display: block; }
.pr-status-text small { display: block; margin-top: 2px; }
.pr-status .btn :deep(svg), .pr-section .btn :deep(svg) { width: 15px; height: 15px; }
.pr-section { margin-bottom: 14px; }
.pr-section h2 { font-size: 1.02rem; margin: 0 0 8px; }
.pr-section p { margin: 0 0 10px; }
.pr-section ol, .pr-section ul { margin: 0; padding-left: 20px; display: grid; gap: 8px; font-size: 0.92rem; }
.pr-section code { background: rgba(255, 255, 255, 0.08); padding: 1px 5px; border-radius: 5px; word-break: break-all; }
.pr-when { display: grid; gap: 6px; margin-bottom: 16px; }
.pr-when select { max-width: 360px; }
.pr-app { border-left: 3px solid var(--brand); }
.pr-app h2 .badge { font-size: 0.7rem; margin-left: 6px; vertical-align: middle; }
.pr-app .btn :deep(svg) { width: 16px; height: 16px; }
.pr-note { margin: 10px 0 0 !important; font-size: 0.88rem; }
.pr-section .btn { margin-bottom: 4px; }
.pr-code { display: inline-block; margin-top: 6px; font-size: 0.8rem; }
@media (max-width: 640px) {
  .pr-status { flex-direction: column; align-items: stretch; }
}
</style>
