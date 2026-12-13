// GG Impressora: programa do computador do balcão. Fica perto do relógio,
// confere os pedidos da loja a cada poucos segundos, avisa quando chega
// pedido (som + janela), deixa aceitar/recusar e imprime a comanda direto na
// impressora, sem janela de "Imprimir?" e sem depender do navegador.

const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, safeStorage, Notification } = require('electron')
const path = require('path')
const fs = require('fs')
const { createClient } = require('@supabase/supabase-js')
const { renderTicket, testOrder } = require('./ticket')

// Banco de produção. A chave é a pública (a mesma do site); quem protege os
// dados são as regras RLS: só o dono da loja enxerga os pedidos dela.
const SUPABASE_URL = 'https://trdkrvqufldcysjmrsqa.supabase.co'
const SUPABASE_KEY = 'sb_publishable_OALiXARUbNZ3z0C6WlOvxw_tTd3OI6Z'

const POLL_MS = 5000
const LOOK_BACK_MS = 12 * 3600e3      // pedidos das últimas 12h (aceite pode vir bem depois)
const CATCH_UP_MS = 30 * 60e3         // ao abrir o programa, só imprime o que é de até 30 min atrás
const PRINT_TIMEOUT_MS = 30000
const SCREEN = '__tela__'
const VIRTUAL = /pdf|xps|onenote|fax|send to|enviar para/i             // "impressora" que só mostra a comanda na tela

if (!app.requestSingleInstanceLock()) app.quit()
app.setAppUserModelId('online.ggvitrine.impressora')
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

// ---------------------------------------------------------------- arquivos
const fileOf = (name) => path.join(app.getPath('userData'), name)
function readJson(name, def) {
  try { return JSON.parse(fs.readFileSync(fileOf(name), 'utf8')) } catch { return def }
}
function writeJson(name, value) {
  try { fs.writeFileSync(fileOf(name), JSON.stringify(value)) } catch (e) { console.error(e) }
}

// Sessão do login guardada criptografada pelo Windows.
function loadAuth() {
  try {
    const buf = fs.readFileSync(fileOf('sessao.bin'))
    return JSON.parse(safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8'))
  } catch { return {} }
}
function saveAuth(all) {
  const txt = JSON.stringify(all)
  try { fs.writeFileSync(fileOf('sessao.bin'), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(txt) : Buffer.from(txt)) } catch (e) { console.error(e) }
}
const authStorage = {
  getItem: (k) => loadAuth()[k] ?? null,
  setItem: (k, v) => { const all = loadAuth(); all[k] = v; saveAuth(all) },
  removeItem: (k) => { const all = loadAuth(); delete all[k]; saveAuth(all) },
}

// ---------------------------------------------------------------- estado
const DEFAULTS = {
  printer: '', paper: 80, copies: 1, shift: 0, width: 0, trigger: 'aceitar', reprintEdited: true, autostart: true,
  sound: true, popup: true,
}
let settings = DEFAULTS
let sb = null
let win = null
let tray = null
let quitting = false
let timer = null
let checking = false
let business = null
let baseline = false     // próxima conferência só marca o que já existe (acabou de entrar)
let firstCheck = true
let lastOrders = []
const alerted = new Set()  // pedidos novos que já tocaram
const state = {
  screen: 'loading', email: '', business: null, kindWarning: '', lastCheck: null, lastPrinted: null,
  error: '', printError: '', orders: [], update: '',
}

function push() {
  state.orders = lastOrders.map(view)
  if (win && !win.isDestroyed()) win.webContents.send('state', publicState())
  if (tray) {
    const waiting = lastOrders.filter((o) => o.status === 'novo').length
    tray.setToolTip(state.screen !== 'ok' ? 'GG Impressora · entre com a conta da loja'
      : `GG Impressora · ${state.business}${waiting ? ` · ${waiting} pedido(s) esperando aceitar` : ' · ligada'}`)
  }
}
const publicState = () => ({ ...state, settings, version: app.getVersion() })

// Pedidos já impressos: { id: { at, fp, ok, err } }. fp muda quando o pedido é editado.
let printed = {}
function savePrinted() {
  const now = Date.now()
  for (const id in printed) if (now - printed[id].at > 2 * 864e5) delete printed[id]
  writeJson('impressos.json', printed)
}
const fingerprint = (o) => `${Number(o.total).toFixed(2)}|${(o.order_items ?? []).map((i) => `${i.qty}x${i.name}`).sort().join(',')}`

// O que a janela mostra de cada pedido.
function view(o) {
  const rec = printed[o.id]
  let print = 'nao'
  if (rec?.ok === false) print = 'erro'
  else if (rec?.printedAt) print = 'impresso'
  else if (rec?.queued) print = 'imprimindo'
  else if (rec) print = 'pulado'
  else if (settings.trigger === 'aceitar' && o.status === 'novo') print = 'aguardando'
  return {
    id: o.id, number: o.number, customer: o.customer_name, total: Number(o.total), status: o.status,
    mode: o.mode, created_at: o.created_at, source: o.source ?? 'site',
    items: (o.order_items ?? []).map((i) => `${i.qty}x ${i.name}`).join(', '),
    notes: o.notes ?? '',
    itemNotes: (o.order_items ?? []).filter((i) => i.note).map((i) => `${i.name}: ${i.note}`),
    print, printedAt: rec?.printedAt ?? null, printErr: rec?.err ?? '',
  }
}

// ---------------------------------------------------------------- impressão
let queue = Promise.resolve()
function enqueue(order, edited) {
  queue = queue.then(() => printOne(order, edited)).catch(() => {})
  return queue
}

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('a impressora não respondeu')), ms))])
}

async function printOne(order, edited) {
  const html = renderTicket(order, business ?? { name: 'GG Impressora' }, { edited, paper: settings.paper, shift: settings.shift, width: settings.width })
  const url = 'data:text/html;charset=utf-8,' + encodeURIComponent(html)
  const rec = order.id ? (printed[order.id] ??= { at: Date.now(), fp: fingerprint(order) }) : null
  if (rec) rec.queued = true

  // Sem impressora: abre a comanda numa janelinha pra conferir.
  if (settings.printer === SCREEN) {
    const w = new BrowserWindow({
      width: settings.paper === 58 ? 260 : 340, height: 640, title: `Comanda #${order.number}${edited ? ' (alterado)' : ''}`,
      icon: iconImage(256), autoHideMenuBar: true, webPreferences: { javascript: false },
    })
    w.setMenu(null)
    w.loadURL(url)
    markPrinted(order, rec, edited)
    return
  }

  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false } })
  try {
    // "Impressora" que só salva arquivo (PDF, XPS, OneNote, Fax) abre a janela
    // de salvar no Windows: não manda pra ela.
    const printers = await w.webContents.getPrintersAsync()
    const target = settings.printer ? printers.find((p) => p.name === settings.printer) : printers.find((p) => p.isDefault)
    if (!target) throw new Error(settings.printer ? `a impressora "${settings.printer}" não foi encontrada` : 'nenhuma impressora instalada')
    if (VIRTUAL.test(target.name)) {
      throw new Error(`"${target.displayName || target.name}" não é impressora de verdade (só salva arquivo). Instale a impressora da comanda ou escolha "Sem impressora: mostrar na tela"`)
    }
    await w.loadURL(url)
    await withTimeout(new Promise((resolve, reject) => {
      w.webContents.print({
        silent: true, printBackground: false, copies: Math.max(1, Number(settings.copies) || 1),
        deviceName: settings.printer || undefined, margins: { marginType: 'printableArea' },
      }, (ok, reason) => (ok ? resolve() : reject(new Error(reason || 'falha'))))
    }), PRINT_TIMEOUT_MS)
    markPrinted(order, rec, edited)
  } catch (e) {
    const msg = /^no.*printer|invalid.*device|deviceName/i.test(e.message) ? 'nenhuma impressora encontrada' : e.message
    if (rec) { rec.ok = false; rec.err = msg }
    state.printError = `Não consegui imprimir o pedido #${order.number} (${msg}). Confira se a impressora está ligada e com papel, ou escolha outra.`
    notify('Erro na impressão', state.printError)
  } finally {
    if (!w.isDestroyed()) w.destroy()
    savePrinted()
    push()
  }
}

function markPrinted(order, rec, edited) {
  if (rec) { rec.ok = true; rec.err = ''; rec.printedAt = new Date().toISOString() }
  state.lastPrinted = { number: order.number, at: new Date().toISOString(), edited }
  state.printError = ''
}

function notify(title, body, onClick) {
  if (!Notification.isSupported()) return
  const n = new Notification({ title, body })
  if (onClick) n.on('click', onClick)
  n.show()
}

// ---------------------------------------------------------------- pedidos
async function fetchOrders() {
  const { data, error } = await sb.from('orders').select('*, order_items(*)')
    .eq('business_id', business.id)
    .gte('created_at', new Date(Date.now() - LOOK_BACK_MS).toISOString())
    .order('created_at', { ascending: true })
  if (error) throw error
  return data ?? []
}

async function check() {
  if (checking || !business) return
  checking = true
  try {
    const data = await fetchOrders()
    const { data: b } = await sb.from('businesses').select('auto_accept').eq('id', business.id).maybeSingle()
    if (b) state.autoAccept = !!b.auto_accept
    const now = Date.now()
    const fresh = []
    for (const o of data) {
      // Venda lançada à mão no painel não é pedido chegando.
      if ((o.source ?? 'site') !== 'site' || o.status === 'cancelado') continue

      // Aviso de pedido chegando (só os que chegaram com o programa aberto). Com o
      // aceite automático ele já chega "Preparando" e avisa do mesmo jeito.
      if (!alerted.has(o.id)) {
        alerted.add(o.id)
        if (!baseline && !firstCheck) fresh.push(o)
      }

      if (settings.trigger === 'aceitar' && o.status === 'novo') continue
      const fp = fingerprint(o)
      const rec = printed[o.id]
      if (!rec) {
        const old = firstCheck && now - new Date(o.created_at).getTime() > CATCH_UP_MS
        const go = !baseline && !old
        printed[o.id] = { at: now, fp, queued: go }
        if (go) enqueue(o, false)
      } else if (rec.fp !== fp) {
        rec.fp = fp
        if (!baseline && settings.reprintEdited && rec.printedAt) enqueue(o, true)
      }
    }
    lastOrders = data.filter((o) => (o.source ?? 'site') === 'site' && !['cancelado', 'entregue'].includes(o.status)).reverse().slice(0, 40)
    baseline = false
    firstCheck = false
    savePrinted()
    state.lastCheck = new Date().toISOString()
    state.error = ''
    if (fresh.length) newOrders(fresh)
  } catch (e) {
    state.error = /fetch|network|ENOTFOUND|ECONN/i.test(String(e.message))
      ? 'Sem internet. Tentando de novo...' : `Erro ao buscar pedidos: ${e.message}`
  } finally {
    checking = false
    push()
  }
}

function newOrders(list) {
  const last = list[list.length - 1]
  const money = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  notify(list.length > 1 ? `${list.length} pedidos novos` : `Pedido novo #${last.number}`,
    `${last.customer_name} · ${money(last.total)} · ${last.mode === 'entrega' ? 'Entrega' : 'Retirada'}`
      + (list.some((o) => o.notes?.trim() || (o.order_items ?? []).some((i) => i.note?.trim())) ? ' · ⚠️ TEM OBSERVAÇÃO' : ''), showWindow)
  if (settings.popup) {
    showWindow()
    win.flashFrame(true)
  }
  if (win && !win.isDestroyed()) win.webContents.send('ring')
}

function startWatching() {
  clearInterval(timer)
  timer = setInterval(check, POLL_MS)
  check()
}

async function loadBusiness() {
  const { data: { session } } = await sb.auth.getSession()
  if (!session) { state.screen = 'login'; business = null; clearInterval(timer); push(); return false }
  state.email = session.user.email
  const { data: members, error } = await sb.from('business_members').select('business_id').eq('user_id', session.user.id).limit(1)
  if (error) throw error
  if (!members?.length) throw new Error('Esta conta não tem loja cadastrada.')
  const { data: biz, error: err2 } = await sb.from('businesses').select('*').eq('id', members[0].business_id).single()
  if (err2) throw err2
  business = biz
  state.business = biz.name
  state.autoAccept = !!biz.auto_accept
  state.kindWarning = biz.kind === 'cardapio' ? ''
    : `"${biz.name}" é uma loja de agendamento: ela não recebe pedidos, então não sai comanda. Entre com a conta de uma loja de cardápio.`
  state.screen = 'ok'
  push()
  return true
}

// ---------------------------------------------------------------- janela
function iconImage(size) {
  return nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')).resize({ width: size, height: size })
}

function createWindow() {
  win = new BrowserWindow({
    width: 480, height: 760, minWidth: 400, minHeight: 500, maximizable: true, title: 'GG Impressora',
    icon: iconImage(256), backgroundColor: '#050b16', autoHideMenuBar: true, show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false,
      backgroundThrottling: false,   // som de pedido novo mesmo com a janela escondida
    },
  })
  win.setMenu(null)
  win.loadFile(path.join(__dirname, 'ui', 'index.html'))
  win.on('focus', () => win.flashFrame(false))
  // Fechar a janela não fecha o programa: ele continua perto do relógio.
  win.on('close', (e) => {
    if (quitting) return
    e.preventDefault()
    win.hide()
    if (!readJson('avisou.json', false)) {
      notify('GG Impressora continua ligada', 'Ela fica perto do relógio imprimindo os pedidos. Pra sair de vez: botão direito no ícone › Sair.')
      writeJson('avisou.json', true)
    }
  })
}

function showWindow() {
  if (!win || win.isDestroyed()) createWindow()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function applyAutostart() {
  if (!app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: !!settings.autostart, args: ['--oculto'] })
}

// Atualização sozinha (baixa a versão nova do GitHub e instala ao fechar).
function setupUpdates() {
  if (!app.isPackaged) return
  let autoUpdater
  try { ({ autoUpdater } = require('electron-updater')) } catch { return }
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('update-downloaded', (info) => {
    state.update = `Versão ${info.version} baixada. Ela entra sozinha quando o computador reiniciar, ou clique em "Atualizar agora".`
    push()
  })
  autoUpdater.on('error', () => {})
  const run = () => autoUpdater.checkForUpdates().catch(() => {})
  run()
  setInterval(run, 6 * 3600e3)
  ipcMain.handle('install-update', () => { quitting = true; autoUpdater.quitAndInstall(true, true) })
}

// ---------------------------------------------------------------- IPC
ipcMain.handle('state', () => publicState())
ipcMain.handle('printers', async () => {
  const list = (await win.webContents.getPrintersAsync()).filter((p) => !VIRTUAL.test(p.name))
  return list.map((p) => ({ name: p.name, label: p.displayName || p.name, isDefault: p.isDefault }))
})
ipcMain.handle('login', async (_e, email, password) => {
  const { error } = await sb.auth.signInWithPassword({ email: String(email).trim(), password })
  if (error) return { error: /invalid/i.test(error.message) ? 'E-mail ou senha incorretos.' : error.message }
  try {
    await loadBusiness()
  } catch (e) {
    await sb.auth.signOut()
    state.screen = 'login'
    return { error: e.message }
  }
  baseline = true   // o que já existe não sai de novo
  alerted.clear()
  startWatching()
  return { ok: true }
})
ipcMain.handle('logout', async () => {
  clearInterval(timer)
  await sb.auth.signOut().catch(() => {})
  business = null
  lastOrders = []
  state.screen = 'login'
  state.business = null
  state.kindWarning = ''
  push()
})
ipcMain.handle('save-settings', (_e, s) => {
  const before = settings.trigger
  settings = { ...settings, ...s }
  // Trocou "quando aceitar" por "quando chegar": os que estão esperando não
  // saem todos de uma vez (dá pra imprimir um a um pela lista).
  if (before !== settings.trigger) baseline = true
  writeJson('config.json', settings)
  applyAutostart()
  push()
  return publicState()
})
// Aceite automático da loja (o mesmo botão da tela Pedidos do painel).
ipcMain.handle('auto-accept', async (_e, value) => {
  const { error } = await sb.from('businesses').update({ auto_accept: !!value }).eq('id', business.id)
  if (error) return { error: error.message }
  business.auto_accept = !!value
  state.autoAccept = !!value
  push()
  return { ok: true }
})
ipcMain.handle('test-print', () => enqueue(testOrder(), false))

async function setStatus(id, from, to) {
  const { data, error } = await sb.from('orders').update({ status: to }).eq('id', id).eq('status', from).select('id')
  if (error) return { error: error.message }
  if (!data?.length) return { error: 'Este pedido já foi mexido pelo painel. A lista vai atualizar.' }
  return { ok: true }
}
ipcMain.handle('accept', async (_e, id) => {
  const r = await setStatus(id, 'novo', 'preparando')
  await check()   // no modo "quando aceitar", a comanda sai agora
  return r
})
ipcMain.handle('reject', async (_e, id) => {
  const r = await setStatus(id, 'novo', 'cancelado')
  await check()
  return r
})
ipcMain.handle('print-order', async (_e, id) => {
  const { data, error } = await sb.from('orders').select('*, order_items(*)').eq('id', id).single()
  if (error) return { error: error.message }
  const rec = printed[id]
  if (rec) rec.fp = fingerprint(data)
  await enqueue(data, false)
  return { ok: true }
})

// ---------------------------------------------------------------- início
app.on('second-instance', showWindow)
app.on('before-quit', () => { quitting = true })
app.on('window-all-closed', (e) => e?.preventDefault?.())

app.whenReady().then(async () => {
  settings = { ...DEFAULTS, ...readJson('config.json', {}) }
  printed = readJson('impressos.json', {})
  applyAutostart()

  sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  })
  sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' && state.screen === 'ok') { state.screen = 'login'; business = null; clearInterval(timer); push() }
  })

  createWindow()
  tray = new Tray(iconImage(16))
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir GG Impressora', click: showWindow },
    { label: 'Imprimir comanda de teste', click: () => enqueue(testOrder(), false) },
    { type: 'separator' },
    { label: 'Sair (para de imprimir)', click: () => { quitting = true; app.quit() } },
  ]))
  tray.on('click', showWindow)

  const hidden = process.argv.includes('--oculto')
  try {
    if (await loadBusiness()) startWatching()
  } catch (e) {
    state.screen = 'login'
    state.error = e.message
  }
  if (!hidden || state.screen !== 'ok') showWindow()
  push()
  setupUpdates()
})
