<script setup>
// Editar um pedido que já chegou: o cliente pediu pra acrescentar ou tirar
// alguma coisa. Mexe nos itens, na taxa de entrega e na observação, e
// recalcula o total do mesmo jeito que a place_order (desconto do cupom
// mantido, acréscimo do cartão refeito em cima do novo valor).
import { ref, computed, onMounted } from 'vue'
import { supabase, unwrap } from '@/lib/supabase'
import { useBusiness } from '@/lib/business'
import { money } from '@/lib/format'
import Icon from '@/components/Icon.vue'

const props = defineProps({ order: { type: Object, required: true } })
const emit = defineEmits(['close', 'saved'])
const biz = useBusiness()
const o = props.order

let tmp = 0
const lines = ref((o.order_items ?? []).map((i) => ({
  key: i.id, id: i.id, item_id: i.item_id, name: i.name, unit_price: Number(i.unit_price),
  qty: i.qty, origQty: i.qty, addons: i.addons ?? [], note: i.note ?? '',
})))
const removed = ref([])   // ids de order_items que saem
const fee = ref(String(Number(o.delivery_fee) || ''))
const feeTouched = ref(false)
const notes = ref(o.notes ?? '')
const categories = ref([])
const search = ref('')
const picking = ref(null)   // produto com adicionais sendo montado
const error = ref('')
const saving = ref(false)

onMounted(async () => {
  const bid = biz.business.id
  try {
    const [cats, items] = await Promise.all([
      supabase.from('menu_categories').select('id, name').eq('business_id', bid).order('sort_order').order('name'),
      supabase.from('menu_items').select('id, name, price, category_id, available, addon_groups').eq('business_id', bid).order('sort_order').order('name'),
    ])
    const list = unwrap(items)
    categories.value = unwrap(cats).map((c) => ({ ...c, items: list.filter((i) => i.category_id === c.id) }))
  } catch (e) {
    error.value = e.message
  }
})

const visibleCats = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return []
  return categories.value
    .map((c) => ({ ...c, items: c.items.filter((i) => i.name.toLowerCase().includes(q)) }))
    .filter((c) => c.items.length)
})
const browseCats = computed(() => categories.value.filter((c) => c.items.length))
const openCat = ref(null)

const groupsOf = (item) => (item.addon_groups ?? [])
  .map((g) => ({ ...g, options: (g.options ?? []).filter((op) => op.available !== false) }))
  .filter((g) => g.options.length)

function addItem(item) {
  if (groupsOf(item).length) {
    picking.value = { item, chosen: {}, note: '' }
    return
  }
  pushLine(item, [], '')
}

function pushLine(item, addons, note) {
  const unit = Number(item.price) + addons.reduce((s, a) => s + Number(a.price) * (a.qty || 1), 0)
  // Mesmo produto, sem adicionais nem obs., acrescentado agora: só soma a quantidade.
  const same = !addons.length && !note && lines.value.find((l) => !l.id && l.item_id === item.id && !l.addons.length && !l.note)
  if (same) same.qty = Math.min(99, same.qty + 1)
  else lines.value.push({ key: `n${++tmp}`, id: null, item_id: item.id, name: item.name, unit_price: unit, qty: 1, origQty: 0, addons, note })
  search.value = ''
}

function confirmPick() {
  const p = picking.value
  const addons = []
  groupsOf(p.item).forEach((g) => g.options.forEach((op) => {
    if (p.chosen[`${g.name}|${op.id}`]) addons.push({ group: g.name, name: op.name, price: Number(op.price) || 0, qty: 1 })
  }))
  pushLine(p.item, addons, p.note.trim())
  picking.value = null
}
const pickTotal = computed(() => {
  const p = picking.value
  if (!p) return 0
  let t = Number(p.item.price)
  groupsOf(p.item).forEach((g) => g.options.forEach((op) => { if (p.chosen[`${g.name}|${op.id}`]) t += Number(op.price) || 0 }))
  return t
})

function step(l, d) {
  const n = l.qty + d
  if (n <= 0) { remove(l); return }
  l.qty = Math.min(99, n)
}
function remove(l) {
  if (l.id) removed.value.push(l.id)
  lines.value = lines.value.filter((x) => x !== l)
}

const subtotal = computed(() => lines.value.reduce((s, l) => s + l.unit_price * l.qty, 0))
const deliveryFee = computed(() => (o.mode === 'entrega' ? Math.max(0, Number(fee.value) || 0) : 0))
const discount = computed(() => Math.min(Number(o.discount) || 0, subtotal.value))
const cardFee = computed(() => {
  if (!Number(o.card_fee)) return 0
  const pct = Number(biz.business.card_fee_pct) || 0
  return pct ? Math.round(Math.max(subtotal.value - discount.value, 0) * pct) / 100 : Number(o.card_fee)
})
const total = computed(() => Math.max(subtotal.value + deliveryFee.value - discount.value, 0) + cardFee.value)
const diff = computed(() => total.value - Number(o.total))

const addonText = (l) => l.addons.map((a) => (a.qty > 1 ? `${a.qty}x ${a.name}` : a.name)).join(', ')

async function save(print) {
  error.value = ''
  if (!lines.value.length) { error.value = 'O pedido precisa ter pelo menos um item. Pra desistir de tudo, cancele o pedido.'; return }
  saving.value = true
  const bid = biz.business.id
  try {
    const fresh = lines.value.filter((l) => !l.id)
    if (fresh.length) {
      unwrap(await supabase.from('order_items').insert(fresh.map((l) => ({
        order_id: o.id, business_id: bid, item_id: l.item_id, name: l.name,
        unit_price: l.unit_price, qty: l.qty, total: l.unit_price * l.qty,
        addons: l.addons, note: l.note || null,
      }))))
    }
    for (const l of lines.value.filter((x) => x.id && x.qty !== x.origQty)) {
      unwrap(await supabase.from('order_items').update({ qty: l.qty, total: l.unit_price * l.qty }).eq('id', l.id))
    }
    if (removed.value.length) {
      unwrap(await supabase.from('order_items').delete().in('id', removed.value))
    }
    const patch = {
      subtotal: subtotal.value, delivery_fee: deliveryFee.value, discount: discount.value,
      card_fee: cardFee.value, total: total.value, notes: notes.value.trim() || null,
    }
    // Loja digitou a taxa do bairro fora da lista: não está mais "a combinar".
    if (o.fee_pending && feeTouched.value) patch.fee_pending = false
    unwrap(await supabase.from('orders').update(patch).eq('id', o.id))
    const updated = unwrap(await supabase.from('orders').select('*, order_items(*)').eq('id', o.id).single())
    emit('saved', updated, print)
  } catch (e) {
    error.value = e.message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="sheet-backdrop" @click.self="emit('close')">
    <form class="sheet eo" @submit.prevent="save(false)">
      <div class="spread eo-head">
        <h2>Editar pedido #{{ o.number }}</h2>
        <button type="button" class="btn small secondary" @click="emit('close')">Fechar</button>
      </div>
      <p class="muted eo-lede">{{ o.customer_name }} · o total é recalculado sozinho.</p>

      <div class="eo-lines">
        <div v-for="l in lines" :key="l.key" class="eo-line" :class="{ new: !l.id }">
          <div class="eo-line-main">
            <span class="eo-line-name">{{ l.name }}<span v-if="!l.id" class="badge green eo-new">novo</span></span>
            <small v-if="l.addons.length">+ {{ addonText(l) }}</small>
            <small v-if="l.note">Obs.: {{ l.note }}</small>
            <small class="muted">{{ money(l.unit_price) }} cada</small>
          </div>
          <div class="eo-step">
            <button type="button" aria-label="Diminuir" @click="step(l, -1)"><Icon :name="l.qty === 1 ? 'trash' : 'minus'" /></button>
            <span>{{ l.qty }}</span>
            <button type="button" aria-label="Aumentar" @click="step(l, 1)"><Icon name="plus" /></button>
          </div>
          <strong class="eo-line-total">{{ money(l.unit_price * l.qty) }}</strong>
        </div>
        <p v-if="!lines.length" class="muted eo-empty">Nenhum item. Acrescente um produto abaixo.</p>
      </div>

      <div v-if="picking" class="eo-pick">
        <div class="spread"><strong>{{ picking.item.name }}</strong><span class="muted">{{ money(pickTotal) }}</span></div>
        <div v-for="g in groupsOf(picking.item)" :key="g.name" class="eo-group">
          <small class="eo-cat-name">{{ g.name }}</small>
          <div class="chips">
            <button v-for="op in g.options" :key="op.id" type="button" class="chip"
                    :class="{ selected: picking.chosen[`${g.name}|${op.id}`] }"
                    @click="picking.chosen[`${g.name}|${op.id}`] = !picking.chosen[`${g.name}|${op.id}`]">
              {{ op.name }}<template v-if="Number(op.price)"> +{{ money(op.price) }}</template>
            </button>
          </div>
        </div>
        <input v-model="picking.note" placeholder="Observação do item (opcional)" />
        <div class="chips eo-pick-actions">
          <button type="button" class="btn small" @click="confirmPick"><Icon name="plus" />Acrescentar</button>
          <button type="button" class="btn small secondary" @click="picking = null">Voltar</button>
        </div>
      </div>

      <div v-else class="eo-add">
        <label class="eo-add-label">Acrescentar produto</label>
        <input v-model="search" placeholder="Buscar produto do cardápio..." />
        <div class="eo-menu">
          <p v-if="!categories.length && !error" class="muted">Carregando cardápio...</p>
          <template v-if="search.trim()">
            <div v-for="c in visibleCats" :key="c.id">
              <small class="eo-cat-name">{{ c.name }}</small>
              <button v-for="i in c.items" :key="i.id" type="button" class="eo-item" :class="{ off: !i.available }" @click="addItem(i)">
                <span>{{ i.name }}<small v-if="!i.available"> · esgotado</small></span>
                <span class="muted">{{ money(i.price) }}</span><Icon name="plus" />
              </button>
            </div>
            <p v-if="!visibleCats.length" class="muted">Nenhum produto com esse nome.</p>
          </template>
          <template v-else>
            <div v-for="c in browseCats" :key="c.id">
              <button type="button" class="eo-cat-toggle" @click="openCat = openCat === c.id ? null : c.id">
                <span>{{ c.name }}</span><Icon :name="openCat === c.id ? 'minus' : 'plus'" />
              </button>
              <template v-if="openCat === c.id">
                <button v-for="i in c.items" :key="i.id" type="button" class="eo-item" :class="{ off: !i.available }" @click="addItem(i)">
                  <span>{{ i.name }}<small v-if="!i.available"> · esgotado</small></span>
                  <span class="muted">{{ money(i.price) }}</span><Icon name="plus" />
                </button>
              </template>
            </div>
          </template>
        </div>
      </div>

      <div v-if="o.mode === 'entrega'" class="field">
        <label>Taxa de entrega (R$)<small v-if="o.fee_pending"> · bairro fora da lista, a combinar</small></label>
        <input v-model="fee" type="number" min="0" step="0.01" placeholder="0" @input="feeTouched = true" />
      </div>
      <div class="field"><label>Observações do pedido</label><input v-model="notes" /></div>

      <div class="eo-total">
        <div class="spread"><span class="muted">Subtotal</span><span>{{ money(subtotal) }}</span></div>
        <div v-if="o.mode === 'entrega'" class="spread"><span class="muted">Entrega</span><span>{{ money(deliveryFee) }}</span></div>
        <div v-if="discount" class="spread"><span class="muted">Desconto ({{ o.coupon_code }})</span><span>-{{ money(discount) }}</span></div>
        <div v-if="cardFee" class="spread"><span class="muted">Acréscimo do cartão</span><span>{{ money(cardFee) }}</span></div>
        <div class="spread eo-sum"><span>Novo total</span><span class="gradient-text">{{ money(total) }}</span></div>
        <small v-if="Math.abs(diff) >= 0.01" class="eo-diff" :class="diff > 0 ? 'up' : 'down'">
          {{ diff > 0 ? `+${money(diff)} a mais` : `${money(-diff)} a menos` }} que antes ({{ money(o.total) }})
        </small>
      </div>
      <div v-if="error" class="error">{{ error }}</div>
      <div class="eo-actions">
        <button type="button" class="btn large" :disabled="saving || !lines.length" @click="save(true)">
          <Icon name="printer" />{{ saving ? 'Salvando...' : 'Salvar e imprimir' }}
        </button>
        <button class="btn large secondary" :disabled="saving || !lines.length">
          <Icon name="check" />Só salvar
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.eo-head h2 { margin: 0; font-size: 1.25rem; }
.eo-lede { margin: 4px 0 12px; font-size: 0.88rem; }
.eo-lines { border: 1px solid var(--border); border-radius: 14px; padding: 4px 12px; margin-bottom: 14px; }
.eo-line { display: flex; align-items: center; gap: 10px; padding: 9px 0; }
.eo-line + .eo-line { border-top: 1px solid var(--border); }
.eo-line-main { flex: 1; min-width: 0; display: grid; gap: 1px; }
.eo-line-name { font-weight: 600; font-size: 0.93rem; }
.eo-line-main small { font-size: 0.8rem; color: var(--silver); }
.eo-new { margin-left: 6px; font-size: 0.68rem; padding: 1px 7px; vertical-align: middle; }
.eo-line-total { min-width: 72px; text-align: right; font-size: 0.92rem; }
.eo-empty { margin: 10px 0; font-size: 0.88rem; }
.eo-step { display: inline-flex; align-items: center; gap: 4px; }
.eo-step button { width: 28px; height: 28px; border-radius: 50%; border: 1px solid var(--border); background: var(--surface); color: var(--text); display: grid; place-items: center; cursor: pointer; }
.eo-step button svg { width: 14px; height: 14px; }
.eo-step span { min-width: 20px; text-align: center; font-weight: 700; }
.eo-add { margin-bottom: 14px; }
.eo-add-label { display: block; font-size: 0.85rem; font-weight: 600; margin-bottom: 6px; }
.eo-add input { width: 100%; margin-bottom: 8px; }
.eo-menu { max-height: 30vh; overflow-y: auto; border: 1px solid var(--border); border-radius: 14px; padding: 4px 10px; }
.eo-cat-name { display: block; margin: 8px 0 2px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.08em; font-size: 0.7rem; font-weight: 700; }
.eo-cat-toggle { width: 100%; display: flex; justify-content: space-between; align-items: center; padding: 9px 0; background: none; border: 0; border-top: 1px solid var(--border); color: var(--text); font: inherit; font-weight: 600; cursor: pointer; text-align: left; }
.eo-cat-toggle:first-child { border-top: 0; }
.eo-cat-toggle svg { width: 14px; height: 14px; color: var(--muted); }
.eo-item { width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 4px 8px 12px; background: none; border: 0; border-top: 1px solid var(--border); color: var(--text); font: inherit; font-size: 0.9rem; cursor: pointer; text-align: left; }
.eo-item span:first-child { flex: 1; min-width: 0; }
.eo-item svg { width: 15px; height: 15px; color: var(--brand-ink); flex-shrink: 0; }
.eo-item:hover { background: var(--surface); }
.eo-item.off { opacity: 0.6; }
.eo-pick { border: 1px solid var(--brand); border-radius: 14px; padding: 12px; margin-bottom: 14px; display: grid; gap: 8px; }
.eo-pick input { width: 100%; }
.eo-group .chips { margin-top: 4px; }
.eo-pick-actions .btn svg { width: 14px; height: 14px; }
.eo-total { display: grid; gap: 4px; padding: 12px 0; border-top: 1px solid var(--border); margin-bottom: 10px; }
.eo-sum { font-size: 1.2rem; font-weight: 800; }
.eo-diff { font-weight: 600; }
.eo-diff.up { color: #fbbf24; }
.eo-diff.down { color: #4ade80; }
.eo-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.eo-actions .btn svg { width: 17px; height: 17px; }
@media (max-width: 480px) { .eo-actions { grid-template-columns: 1fr; } }
</style>
