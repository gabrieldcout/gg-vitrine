// Comanda do pedido: o mesmo conteúdo de src/lib/print.js (printOrder) do
// painel, num HTML que cabe em bobina de 80mm ou 58mm.

const SOURCES = { site: 'Site', balcao: 'Balcão', telefone: 'Telefone', ifood: 'iFood', '99food': '99Food' }

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const money = (v) => Number(v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const date = (iso, tz) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: tz })
const time = (iso, tz) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: tz, hour: '2-digit', minute: '2-digit' })

// shift: empurra a comanda pra direita (+) ou esquerda (−), em mm.
// width: largura do texto em mm (0 = padrão da bobina).
function style(paper, shift = 0, width = 0) {
  const w = width || (paper === 58 ? 48 : 72)   // área útil da bobina, em mm
  return `
  * { box-sizing: border-box; }
  @page { margin: 0; }
  body { margin: 0 0 0 ${Math.max(0, shift)}mm; padding: 2mm; width: ${w}mm; position: relative; left: ${Math.min(0, shift)}mm; font: ${paper === 58 ? 11 : 12.5}px/1.35 Arial, Helvetica, sans-serif; color: #000; }
  h1 { font-size: 1.25em; margin: 0; text-align: center; }
  .big { font-size: 1.6em; }
  .sub { text-align: center; margin: 2px 0 0; }
  .alt { text-align: center; font-weight: bold; margin: 4px 0; border: 2px solid #000; padding: 2px; }
  hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
  .row { display: flex; justify-content: space-between; gap: 6px; margin: 2px 0; }
  .row strong { text-align: right; }
  .item { font-weight: bold; }
  .total { font-size: 1.2em; font-weight: bold; }
  .notes { margin: 3px 0 0; white-space: pre-wrap; }
  .extra { margin: 0 0 2px 10px; }
  .extra-note { margin: 1px 0 4px 10px; font-size: 1.12em; font-weight: bold; }
  .obs { border: 2px solid #000; padding: 1.5mm 2mm; margin: 6px 0; }
  .obs-title { display: block; font-size: 0.9em; font-weight: bold; letter-spacing: 1px; }
  .obs-text { display: block; font-size: 1.3em; font-weight: bold; line-height: 1.3; white-space: pre-wrap; margin-top: 2px; }
  .foot { text-align: center; font-size: 0.85em; margin-top: 8px; }`
}

function renderTicket(o, business, { edited = false, paper = 80, shift = 0, width = 0 } = {}) {
  const tz = business.timezone || 'America/Sao_Paulo'
  const items = (o.order_items ?? []).map((i) =>
    `<div class="row item"><span>${esc(i.qty)}x ${esc(i.name)}</span><strong>${esc(money(i.total))}</strong></div>` +
    (i.addons ?? []).map((a) => `<div class="extra">+ ${a.qty > 1 ? `${esc(a.qty)}x ` : ''}${esc(a.name)}</div>`).join('') +
    (i.note ? `<div class="extra-note">&gt;&gt; OBS: ${esc(i.note)}</div>` : '')).join('')
  const change = o.change_for ? ` · troco p/ ${esc(money(o.change_for))}` : ''
  const body = `
    <h1>${esc(business.name)}</h1>
    ${business.phone ? `<p class="sub">${esc(business.phone)}</p>` : ''}
    <hr>
    <h1 class="big">PEDIDO #${esc(o.number)}</h1>
    ${edited ? '<p class="alt">*** PEDIDO ALTERADO ***</p>' : ''}
    ${o.source && o.source !== 'site' ? `<p class="sub"><strong>${esc(SOURCES[o.source] ?? o.source)}</strong></p>` : ''}
    <p class="sub">${esc(date(o.created_at, tz))} às ${esc(time(o.created_at, tz))}</p>
    ${o.notes ? `<div class="obs"><span class="obs-title">⚠ ATENÇÃO · OBSERVAÇÃO DO CLIENTE</span><span class="obs-text">${esc(o.notes)}</span></div>` : ''}
    <hr>
    <div class="row"><span>Cliente</span><strong>${esc(o.customer_name)}</strong></div>
    ${o.phone ? `<div class="row"><span>Telefone</span><strong>${esc(o.phone)}</strong></div>` : ''}
    <div class="row"><strong>${o.mode === 'entrega' ? 'ENTREGA' : 'RETIRADA NO LOCAL'}</strong></div>
    ${o.mode === 'entrega' && o.address ? `<p class="notes">${esc(o.address)}</p>` : ''}
    <hr>
    ${items}
    <hr>
    <div class="row"><span>Subtotal</span><strong>${esc(money(o.subtotal))}</strong></div>
    ${o.fee_pending ? '<div class="row"><span>Entrega</span><strong>A COMBINAR</strong></div>'
      : Number(o.delivery_fee) ? `<div class="row"><span>Entrega</span><strong>${esc(money(o.delivery_fee))}</strong></div>` : ''}
    ${Number(o.discount) ? `<div class="row"><span>Desconto${o.coupon_code ? ` (${esc(o.coupon_code)})` : ''}</span><strong>-${esc(money(o.discount))}</strong></div>` : ''}
    ${Number(o.card_fee) ? `<div class="row"><span>Acréscimo cartão</span><strong>${esc(money(o.card_fee))}</strong></div>` : ''}
    <div class="row total"><span>Total</span><strong>${esc(money(o.total))}</strong></div>
    <div class="row"><span>Pagamento</span><strong>${esc(o.payment)}${change}</strong></div>
    <p class="foot">Impresso em ${esc(new Date().toLocaleString('pt-BR', { timeZone: tz }))}</p>`
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${style(paper, Number(shift) || 0, Number(width) || 0)}</style></head><body>${body}</body></html>`
}

function testOrder() {
  return {
    number: 'TESTE', created_at: new Date().toISOString(), customer_name: 'Cliente de teste', phone: '(00) 00000-0000',
    mode: 'retirada', subtotal: 25, delivery_fee: 0, discount: 0, total: 25, payment: 'PIX',
    order_items: [{ qty: 1, name: 'Produto de teste', total: 25, addons: [{ name: 'Adicional de teste', qty: 1 }] }],
    notes: 'Se saiu sem perguntar nada, está tudo certo.',
  }
}

module.exports = { renderTicket, testOrder }
