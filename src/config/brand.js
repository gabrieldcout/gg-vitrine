// Identidade da plataforma. Trocar o nome aqui muda em todo o sistema.
export const APP_NAME = 'GG Vitrine'
export const APP_DOMAIN = 'ggvitrine.online'
export const APP_SLOGAN = 'Mostre seus serviços. Receba clientes.'
export const SUPPORT_WHATSAPP = '5521966620300' // (21) 96662-0300
// Serviço "montamos sua vitrine". null = valor combinado pelo WhatsApp; um número mostra o preço fixo.
export const SETUP_PRICE = null

// Dados da empresa usados nos Termos de uso e na Política de privacidade.
// Preencher antes do lançamento.
export const LEGAL = {
  company: 'G&G Soluções',
  cnpj: '',                               // ex.: '00.000.000/0001-00'
  email: 'contato@ggvitrine.online',
  city: '',                               // foro, ex.: 'São Paulo/SP'
  updatedAt: '02/10/2026',
}

export const CATEGORIES = [
  'Barbearia',
  'Salão de beleza',
  'Manicure e pedicure',
  'Estética',
  'Sobrancelhas e cílios',
  'Massagem',
  'Tatuagem e piercing',
  'Psicologia',
  'Nutrição',
  'Fisioterapia',
  'Personal trainer',
  'Pilates e yoga',
  'Odontologia',
  'Banho e tosa',
  'Veterinário',
  'Aulas particulares',
  'Aulas de música',
  'Idiomas',
  'Autoescola / instrutor',
  'Lava-jato',
  'Estética automotiva',
  'Oficina mecânica',
  'Quadra esportiva',
  'Sala / coworking',
  'Estúdio de fotografia',
  'Estúdio de gravação',
  'Diarista',
  'Outro',
]

// Segmentos do cardápio online (businesses.kind = 'cardapio'). No cadastro,
// escolher um destes cria a vitrine de pedidos em vez da agenda.
export const FOOD_CATEGORIES = [
  'Pensão / lanchonete',
  'Lanchonete',
  'Hamburgueria',
  'Pizzaria',
  'Restaurante',
  'Marmitaria',
  'Assados e frango',
  'Açaí e sorvetes',
  'Doces e bolos',
  'Padaria',
  'Açougue',
  'Hortifrúti',
  'Bebidas',
  'Gás e água',
  'Outro (pedidos)',
]

// Vitrine de Loja (roupas e mercadorias): mesma vitrine de pedidos, aberta 24h,
// com plano próprio. Manter igual à lista de is_shop_category (migration 0041).
export const SHOP_CATEGORIES = [
  'Loja de roupas',
  'Moda infantil',
  'Moda praia e fitness',
  'Calçados',
  'Acessórios e bijuterias',
  'Cosméticos e perfumaria',
  'Variedades e presentes',
  'Eletrônicos e celulares',
  'Loja e catálogo',
]
export const SHOP_PLAN_ID = 'loja'
export const isShop = (category) => SHOP_CATEGORIES.includes(category)

export const MENU_CATEGORIES = [...FOOD_CATEGORIES, ...SHOP_CATEGORIES]

// Tipo de vitrine pelo segmento.
export function kindForCategory(category) {
  return MENU_CATEGORIES.includes(category) ? 'cardapio' : 'agenda'
}

export function categoriesFor(kind) {
  return kind === 'cardapio' ? MENU_CATEGORIES : CATEGORIES
}

// Palavra usada para o catálogo conforme o segmento.
const NOT_FOOD = ['Gás e água', 'Outro (pedidos)']
export function catalogWord(category) {
  return NOT_FOOD.includes(category) || isShop(category) ? 'Catálogo' : 'Cardápio'
}

// Plano certo pra cada tipo de vitrine: loja só vê o plano Loja; o resto não vê ele.
export function plansFor(list, category) {
  return isShop(category) ? list.filter((p) => p.id === SHOP_PLAN_ID) : list.filter((p) => p.id !== SHOP_PLAN_ID)
}

// Sugestões para o nome de "quem atende" na agenda.
export const STAFF_LABELS = ['Profissional', 'Quadra', 'Sala', 'Espaço', 'Instrutor', 'Professor', 'Box', 'Equipamento']

// Ícones disponíveis para os links que a vitrine pode mostrar.
export const LINK_ICONS = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  globe: 'Site',
  map: 'Localização',
  mail: 'E-mail',
  phone: 'Telefone',
  link: 'Outro link',
}

// Nome amigável de cada recurso dos planos (tabela plans.features).
export const FEATURE_LABELS = {
  agenda: 'Agenda',
  servicos: 'Serviços com preço e duração',
  horarios: 'Configuração de horários',
  clientes: 'Cadastro de clientes',
  agendamento_online: 'Link próprio de agendamento online',
  historico_agendamentos: 'Histórico de agendamentos',
  multi_profissional: 'Agenda individual por profissional',
  relatorios: 'Relatórios',
  historico_clientes: 'Histórico dos clientes',
  bloqueios: 'Bloqueio de horários',
  folgas: 'Controle de folgas',
  lembretes: 'Lembretes automáticos para cliente e profissional',
  relatorios_avancados: 'Relatórios avançados',
  financeiro: 'Controle financeiro e faturamento',
  dashboard: 'Dashboard completo',
  comunicacao_avancada: 'Recursos avançados de comunicação',
  suporte_prioritario: 'Prioridade no suporte',
  galeria: 'Galeria de fotos',
  avaliacoes: 'Avaliações dos clientes',
  qrcode: 'QR Code pronto para imprimir',
  fidelidade: 'Cartão fidelidade digital',
  cupons: 'Cupons de desconto',
  sem_marca: 'Vitrine sem a marca GG Vitrine',
  relatorio_visitas: 'Relatório de visitas e cliques',
  videos: 'Vídeos na galeria',
}
