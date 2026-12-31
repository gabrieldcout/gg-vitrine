<script setup>
// Pré-visualização da vitrine com dados de exemplo. Só existe em desenvolvimento
// (npm run dev): /dev/vitrine (agenda), /dev/vitrine?tipo=cardapio e /dev/vitrine?tipo=loja.
import { useRoute } from 'vue-router'
import PublicPage from './PublicPage.vue'

// tipo: no site de demonstração (build com VITE_DEMO) vem pela rota.
const props = defineProps({ tipo: { type: String, default: '' } })
const route = useRoute()

const soon = (days, h) => new Date(Date.now() + days * 86400000 + h * 3600000).toISOString()
const photo = (seed) => `https://picsum.photos/seed/${seed}/600/600`

const agenda = {
  id: '00000000-0000-0000-0000-000000000000', slug: 'exemplo', timezone: 'America/Sao_Paulo',
  phone: '(11) 98888-7777', address: 'Rua das Flores, 123 - Centro', logo_url: null, live: true,
  staff_label: 'Profissional', description: 'Atendimento com carinho desde 2015.',
  features: ['galeria', 'avaliacoes', 'qrcode', 'fidelidade', 'cupons'],
  links: [
    { id: 'l1', label: 'Instagram', url: 'instagram.com/exemplo', icon: 'instagram' },
    { id: 'l2', label: 'Localização', url: 'https://maps.google.com', icon: 'map' },
  ],
  gallery: [1, 2, 3, 4, 5, 6].map((n) => ({ id: `g${n}`, url: photo(`gg${n}`), caption: n === 1 ? 'Nosso espaço' : null })),
  reviews: {
    average: 4.8, count: 23,
    latest: [
      { author_name: 'Mariana', rating: 5, comment: 'Atendimento impecável, super recomendo!', reply: 'Obrigado, Mariana!', created_at: soon(-2, 0) },
      { author_name: 'Carlos', rating: 4, comment: 'Muito bom, voltarei.', reply: null, created_at: soon(-9, 0) },
    ],
  },
  loyalty: { required: 10, reward: '1 serviço grátis' },
  name: 'Barbearia do Zé', category: 'Barbearia', primary_color: '#b45309',
  services: [
    { id: 's1', name: 'Corte', description: 'Tesoura ou máquina', price: 40, duration_min: 30 },
    { id: 's2', name: 'Corte + barba', description: null, price: 60, duration_min: 60 },
  ],
  professionals: [
    { id: 'p1', name: 'Zé', photo_url: null, service_ids: ['s1', 's2'] },
    { id: 'p2', name: 'Léo', photo_url: null, service_ids: ['s1'] },
  ],
}

// Terça fechada pra mostrar o "Fechado" na lista de horários.
const allHours = [0, 1, 3, 4, 5, 6].map((weekday) => ({ weekday, start: '18:30:00', end: '23:59:00' }))
const cardapio = {
  ...agenda, kind: 'cardapio', name: 'Lanchonete do Beto', category: 'Lanchonete', primary_color: '#dc2626',
  loyalty: { required: 8, reward: '1 lanche grátis' }, services: [], professionals: [],
  store: { accepting_orders: true, open_now: true, pickup_enabled: true, delivery_enabled: true, delivery_fee: 7, min_order: 30, delivery_area: 'Centro e Vila Nova', hours: allHours, delivery_other: true, pix_key: 'beto@lanchonete.com', pix_name: 'Roberto Silva', payment_methods: ['pix', 'dinheiro', 'debito', 'credito'], card_fee_pct: 5,
    zones: [{ id: 'z1', name: 'Centro', fee: 5 }, { id: 'z2', name: 'Vila Nova', fee: 8 }, { id: 'z3', name: 'Jardim América', fee: 12 }] },
  menu: [
    { id: 'c1', name: 'Lanches', items: [
      { id: 'i1', name: 'X-burguer', description: 'Pão, hambúrguer 150g, queijo, alface e tomate.', price: 28, photo_url: photo('burger'), available: true, featured: true,
        addon_groups: [
          { id: 'g1', name: 'Ponto da carne', min: 1, max: 1, options: [{ id: 'o1', name: 'Mal passada', price: 0 }, { id: 'o2', name: 'Ao ponto', price: 0 }, { id: 'o3', name: 'Bem passada', price: 0 }] },
          { id: 'g2', name: 'Ingredientes adicionais', min: 0, max: 3, options: [{ id: 'o4', name: 'Cheddar', price: 3 }, { id: 'o5', name: 'Catupiry', price: 3 }, { id: 'o6', name: 'Bacon', price: 4, max_qty: 2 }, { id: 'o7', name: 'Carne extra', price: 6 }] },
        ] },
      { id: 'i2', name: 'X-bacon', description: null, price: 32, photo_url: null, available: false },
    ] },
    { id: 'c2', name: 'Bebidas', items: [
      { id: 'i3', name: 'Refrigerante lata', description: null, price: 6, photo_url: null, available: true, featured: true },
    ] },
  ],
}

// Loja de roupas: sem horário (aberta 24h), variações tamanho/cor.
const size = (id) => ({ id, name: 'Tamanho', min: 1, max: 1, options: ['P', 'M', 'G', 'GG'].map((n) => ({ id: id + n, name: n, price: n === 'GG' ? 5 : 0 })) })
const color = (id, cores) => ({ id, name: 'Cor', min: 1, max: 1, options: cores.map((n) => ({ id: id + n, name: n, price: 0 })) })
const loja = {
  ...agenda, kind: 'cardapio', name: 'Ateliê Bella Moda', category: 'Loja de roupas', primary_color: '#be185d',
  description: 'Moda feminina com entrega na cidade. Peça pelo site e combine pelo WhatsApp.',
  loyalty: null, services: [], professionals: [], reviews: { average: 4.9, count: 41, latest: [] },
  gallery: [1, 2, 3].map((n) => ({ id: `lg${n}`, url: photo(`moda${n}`), caption: null })),
  store: { accepting_orders: true, open_now: true, pickup_enabled: true, delivery_enabled: true, delivery_fee: 10, min_order: 0, delivery_area: 'Toda a cidade', hours: [], delivery_other: true, pix_key: 'bella@moda.com', pix_name: 'Isabela Souza', payment_methods: ['pix', 'debito', 'credito'], card_fee_pct: 0, zones: [] },
  menu: [
    { id: 'lc1', name: 'Vestidos', items: [
      { id: 'li1', name: 'Vestido midi floral', description: 'Viscose leve, alças reguláveis e forro.', price: 129.9, photo_url: photo('vestido'), available: true, featured: true, addon_groups: [size('ls1'), color('lk1', ['Azul', 'Rosa'])] },
      { id: 'li2', name: 'Vestido tubinho preto', description: 'Malha com elastano, veste do P ao GG.', price: 89.9, photo_url: photo('tubinho'), available: false, addon_groups: [size('ls2')] },
    ] },
    { id: 'lc2', name: 'Blusas', items: [
      { id: 'li3', name: 'Camiseta básica', description: '100% algodão, modelagem tradicional.', price: 39.9, photo_url: photo('camiseta'), available: true, featured: true, addon_groups: [size('ls3'), color('lk3', ['Branca', 'Preta', 'Bege'])] },
      { id: 'li4', name: 'Cropped canelado', description: null, price: 49.9, photo_url: photo('cropped'), available: true, addon_groups: [size('ls4')] },
    ] },
    { id: 'lc3', name: 'Acessórios', items: [
      { id: 'li5', name: 'Bolsa transversal', description: 'Couro sintético, alça ajustável.', price: 79.9, photo_url: photo('bolsa'), available: true },
    ] },
  ],
}

// GB Multimarcas: demonstração pro cliente (site de exemplo no Netlify, sem banco).
const art = (emoji, bg) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/><text x="300" y="355" font-size="260" text-anchor="middle">${emoji}</text></svg>`)
const tam = (id, list = ['P', 'M', 'G', 'GG']) => ({ id, name: 'Tamanho', min: 1, max: 1, options: list.map((n) => ({ id: id + n, name: n, price: 0 })) })
const num = (id, de, ate) => tam(id, Array.from({ length: ate - de + 1 }, (_, k) => String(de + k)))
const cor = (id, cores) => ({ id, name: 'Cor', min: 1, max: 1, options: cores.map((n) => ({ id: id + n, name: n, price: 0 })) })
const gb = {
  ...agenda, demo: true, always_open: true, slug: 'gb-multimarcas',
  kind: 'cardapio', name: 'GB Multimarcas', category: 'Loja de roupas', primary_color: '#111827',
  phone: '', address: null,
  description: 'Roupas, tênis e acessórios das melhores marcas. Escolha pelo site, finalize no WhatsApp e receba em casa.',
  features: ['galeria', 'avaliacoes', 'qrcode'],
  links: [{ id: 'gl1', label: 'Instagram', url: 'instagram.com/', icon: 'instagram' }],
  loyalty: null, services: [], professionals: [],
  reviews: { average: 4.9, count: 37, latest: [
    { author_name: 'Juliana', rating: 5, comment: 'Chegou rapidinho e o tênis é original. Super recomendo!', reply: 'Valeu, Ju! Volte sempre 🖤', created_at: soon(-3, 0) },
    { author_name: 'Rafael', rating: 5, comment: 'Atendimento top, trocaram o tamanho sem complicação.', reply: null, created_at: soon(-11, 0) },
  ] },
  gallery: [['👟', ['#e5e7eb', '#9ca3af']], ['👕', ['#fde68a', '#f59e0b']], ['🧢', ['#bfdbfe', '#3b82f6']], ['👗', ['#fbcfe8', '#ec4899']]]
    .map(([e, bg], n) => ({ id: `gg${n}`, url: art(e, bg), caption: n === 0 ? 'Novidades da semana' : null })),
  store: { accepting_orders: true, open_now: true, pickup_enabled: true, delivery_enabled: true, delivery_fee: 0, min_order: 0, delivery_area: 'Toda a cidade', hours: [], delivery_other: true, pix_key: 'gbmultimarcas@email.com', pix_name: 'GB Multimarcas', payment_methods: ['pix', 'dinheiro', 'debito', 'credito'], card_fee_pct: 0,
    zones: [{ id: 'gz1', name: 'Centro', fee: 5 }, { id: 'gz2', name: 'Bairros próximos', fee: 8 }, { id: 'gz3', name: 'Zona rural', fee: 15 }] },
  menu: [
    { id: 'gc1', name: '🔥 Lançamentos', items: [
      { id: 'gi1', name: 'Tênis casual branco', description: 'Couro sintético, solado emborrachado. Combina com tudo.', price: 249.9, photo_url: art('👟', ['#f3f4f6', '#d1d5db']), available: true, featured: true, stock_left: 4, addon_groups: [num('gs1', 37, 43)] },
      { id: 'gi2', name: 'Moletom canguru oversized', description: 'Flanelado por dentro, capuz forrado e bolso frontal.', price: 189.9, photo_url: art('🧥', ['#d1fae5', '#10b981']), available: true, featured: true, addon_groups: [tam('gs2'), cor('gk2', ['Preto', 'Verde', 'Cinza mescla'])] },
    ] },
    { id: 'gc2', name: 'Masculino', items: [
      { id: 'gi3', name: 'Camiseta básica algodão', description: '100% algodão penteado, gola reforçada.', price: 59.9, photo_url: art('👕', ['#e0e7ff', '#6366f1']), available: true, addon_groups: [tam('gs3'), cor('gk3', ['Branca', 'Preta', 'Azul marinho'])] },
      { id: 'gi4', name: 'Calça jeans slim', description: 'Jeans com elastano, lavagem média.', price: 159.9, photo_url: art('👖', ['#dbeafe', '#2563eb']), available: true, addon_groups: [tam('gs4', ['38', '40', '42', '44', '46', '48'])] },
      { id: 'gi5', name: 'Bermuda tactel', description: null, price: 79.9, photo_url: art('🩳', ['#fef3c7', '#f59e0b']), available: false, addon_groups: [tam('gs5')] },
    ] },
    { id: 'gc3', name: 'Feminino', items: [
      { id: 'gi6', name: 'Vestido midi canelado', description: 'Malha canelada com fenda lateral.', price: 139.9, photo_url: art('👗', ['#fce7f3', '#ec4899']), available: true, featured: true, addon_groups: [tam('gs6', ['P', 'M', 'G']), cor('gk6', ['Preto', 'Rosa', 'Bege'])] },
      { id: 'gi7', name: 'Cropped de alcinha', description: null, price: 49.9, photo_url: art('👚', ['#ede9fe', '#8b5cf6']), available: true, addon_groups: [tam('gs7', ['P', 'M', 'G'])] },
    ] },
    { id: 'gc4', name: 'Acessórios', items: [
      { id: 'gi8', name: 'Boné aba curva', description: 'Ajuste traseiro com fivela.', price: 69.9, photo_url: art('🧢', ['#e5e7eb', '#374151']), available: true, addon_groups: [cor('gk8', ['Preto', 'Branco', 'Bege'])] },
      { id: 'gi9', name: 'Mochila urbana', description: 'Compartimento pra notebook até 15,6".', price: 149.9, photo_url: art('🎒', ['#fee2e2', '#ef4444']), available: true },
      { id: 'gi10', name: 'Óculos de sol', description: 'Proteção UV400, acompanha estojo.', price: 89.9, photo_url: art('🕶️', ['#cffafe', '#06b6d4']), available: true },
    ] },
  ],
}

const presets = { loja, gb, cardapio }
const preset = presets[props.tipo || route.query.tipo] ?? agenda
</script>

<template>
  <PublicPage :preset="preset" />
</template>
