// GG Impressora: programa do computador do balcão. Fica perto do relógio,
// confere os pedidos da loja a cada poucos segundos e imprime a comanda
// direto na impressora, sem janela de "Imprimir?" e sem depender do navegador.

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

if (!app.requestSingleInstanceLock()) app.quit()
app.setAppUserModelId('online.ggvitrine.impressora')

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
const DEFAULTS = { printer: '', paper: 80, copies: 1, trigger: 'aceitar', reprintEdited: true, autostart: true }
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
const state = { screen: 'loading', email: '', business: null, lastCheck: null, lastPrinted: null, error: '', printError: '' }

function push() {
  if (win && !win.isDestroyed()) win.webContents.send('state', publicState())
  if (tray) tray.setToolTip(state.screen === 'ok' ? `GG Impressora · ${state.business} · ligada` : 'GG Impressora · entre com a conta da loja')
}
const publicState = () => ({ ...state, settings, version: app.getVersion() })

// Pedidos já impressos: { id: { at, fp } }. fp muda quando o pedido é editado.
let printed = {}
function savePrinted() {
  const now = Date.now()
  for (const id in printed) if (now - printed[id].at > 2 * 864e5) delete printed[id]
  writeJson('impressos.json', printed)
}
const fingerprint = (o) => `${Number(o.total).toFixed(2)}|${(o.order_items ?? []).map((i) => `${i.qty}x${i.name}`).sort().join(',')}`

// ---------------------------------------------------------------- impressão
let queue = Promise.resolve()
function enqueue(order, edited) {
  queue = queue.then(() => printOne(order, edited)).catch(() => {})
  return queue
}

async function printOne(order, edited) {
  const html = renderTicket(order, business ?? { name: 'GG Impressora' }, { edited, paper: settings.paper })
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false } })
  try {
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
    await new Promise((resolve, reject) => {
      w.webContents.print({
        silent: true, printBackground: false, copies: Math.max(1, Number(settings.copies) || 1),
        deviceName: settings.printer || undefined, margins: { marginType: 'none' },
      }, (ok, reason) => (ok ? resolve() : reject(new Error(reason || 'falha'))))
    })
    state.lastPrinted = { number: order.number, at: new Date().toISOString(), edited }
    state.printError = ''
  } catch (e) {
    state.printError = `Não consegui imprimir o pedido #${order.number} (${e.message}). Confira se a impressora está ligada e com papel.`
    notify('Erro na impressão', state.printError)
  } finally {
    w.destroy()
    push()
  }
}

function notify(title, body) {
  if (Notification.isSupported()) new Notification({ title, body }).show()
}

// ---------------------------------------------------------------- pedidos
async function check() {
  if (checking || !business) return
  checking = true
  try {
    const { data, error } = await sb.from('orders').select('*, order_items(*)')
      .eq('business_id', business.id)
      .gte('created_at', new Date(Date.now() - LOOK_BACK_MS).toISOString())
      .order('created_at', { ascending: true })
    if (error) throw error
    const now = Date.now()
    for (const o of data ?? []) {
      // Venda lançada à mão no painel não é pedido chegando.
      if ((o.source ?? 'site') !== 'site' || o.status === 'cancelado') continue
      if (settings.trigger === 'aceitar' && o.status === 'novo') continue
      const fp = fingerprint(o)
      const rec = printed[o.id]
      if (!rec) {
        const old = firstCheck && now - new Date(o.created_at).getTime() > CATCH_UP_MS
        printed[o.id] = { at: now, fp }
        if (!baseline && !old) enqueue(o, false)
      } else if (rec.fp !== fp) {
        rec.fp = fp
        if (!baseline && settings.reprintEdited) enqueue(o, true)
      }
    }
    baseline = false
    firstCheck = false
    savePrinted()
    state.lastCheck = new Date().toISOString()
    state.error = ''
  } catch (e) {
    state.error = /fetch|network|ENOTFOUND|ECONN/i.test(String(e.message))
      ? 'Sem internet. Tentando de novo...' : `Erro ao buscar pedidos: ${e.message}`
  } finally {
    checking = false
    push()
  }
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
  const { data: biz, error: err2 } = await sb.from('businesses').select('id, name, phone, timezone, kind').eq('id', members[0].business_id).single()
  if (err2) throw err2
  business = biz
  state.business = biz.name
  state.screen = 'ok'
  push()
  return true
}

// ---------------------------------------------------------------- janela
function iconImage(size) {
  return nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')).resize({ width: size, height: size })
}

function showWindow() {
  if (!win || win.isDestroyed()) {
    win = new BrowserWindow({
      width: 460, height: 640, resizable: false, maximizable: false, title: 'GG Impressora',
      icon: iconImage(256), backgroundColor: '#050b16', autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
    })
    win.setMenu(null)
    win.loadFile(path.join(__dirname, 'ui', 'index.html'))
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
  win.show()
  win.focus()
}

function applyAutostart() {
  if (!app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: !!settings.autostart, args: ['--oculto'] })
}

// ---------------------------------------------------------------- IPC
ipcMain.handle('state', () => publicState())
ipcMain.handle('printers', async () => {
  const list = await (win ?? BrowserWindow.getAllWindows()[0]).webContents.getPrintersAsync()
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
  startWatching()
  return { ok: true }
})
ipcMain.handle('logout', async () => {
  clearInterval(timer)
  await sb.auth.signOut().catch(() => {})
  business = null
  state.screen = 'login'
  state.business = null
  push()
})
ipcMain.handle('save-settings', (_e, s) => {
  const before = settings.trigger
  settings = { ...settings, ...s }
  writeJson('config.json', settings)
  applyAutostart()
  // Mudou de "quando aceitar" pra "quando chegar": os que estão como novo agora
  // contariam como não impressos. Não despeja tudo de uma vez.
  if (before !== settings.trigger) baseline = true
  push()
  return publicState()
})
ipcMain.handle('test-print', () => enqueue(testOrder(), false))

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
})
