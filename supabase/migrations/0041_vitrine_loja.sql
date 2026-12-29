-- =====================================================================
-- GG Vitrine — 0041: vitrine de Loja (roupas e mercadorias em geral)
--
-- Como aplicar: Supabase > SQL Editor > cole este arquivo inteiro > Run.
-- Pode ser rodado de novo com segurança. Precisa da 0040 antes.
--
-- A Loja usa a mesma vitrine de pedidos do cardápio (kind 'cardapio'), com:
--   * plano próprio "Loja" (R$ 70/mês, plano único, com todos os recursos);
--   * loja online aberta 24h (businesses.always_open), sem horário;
--   * segmentos de loja no cadastro (lista em is_shop_category abaixo e em
--     src/config/brand.js SHOP_CATEGORIES: manter as duas iguais).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Plano Loja: plano único, com tudo do Rede (financeiro, visitas, cupons...).
-- ---------------------------------------------------------------------
insert into plans (id, name, base_price, max_professionals, max_customers, max_businesses, features, sort_order)
values ('loja', 'Loja', 70.00, null, null, 1, array[]::text[], 10)
on conflict (id) do update set name = excluded.name, base_price = excluded.base_price,
                               max_businesses = excluded.max_businesses, sort_order = excluded.sort_order;
update plans set features = (select features from plans where id = 'rede') where id = 'loja';

-- ---------------------------------------------------------------------
-- Loja online aberta 24h
-- ---------------------------------------------------------------------
alter table businesses add column if not exists always_open boolean not null default false;
grant update (always_open) on businesses to authenticated;

create or replace function is_shop_category(p_category text) returns boolean
language sql immutable as $$
  select p_category in ('Loja de roupas', 'Moda infantil', 'Moda praia e fitness', 'Calçados',
                        'Acessórios e bijuterias', 'Cosméticos e perfumaria', 'Variedades e presentes',
                        'Eletrônicos e celulares', 'Loja e catálogo')
$$;

-- Vitrine nova de loja já nasce aberta 24h.
create or replace function shop_always_open() returns trigger
language plpgsql as $$
begin
  if is_shop_category(new.category) then new.always_open := true; end if;
  return new;
end $$;
drop trigger if exists shop_always_open on businesses;
create trigger shop_always_open before insert on businesses
  for each row execute function shop_always_open();

-- Lojas que já existem com segmento de loja.
update businesses set always_open = true where is_shop_category(category) and not always_open;

-- Aberta agora: 24h ligado, ou pelo horário de funcionamento (como antes).
create or replace function is_store_open(bid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with n as (
    select extract(dow from (now() at time zone b.timezone))::int as wd,
           (now() at time zone b.timezone)::time as t
      from businesses b where b.id = bid)
  select coalesce((select always_open from businesses where id = bid), false) or exists (
    select 1 from store_hours h, n
     where h.business_id = bid and (
       (h.end_time > h.start_time and h.weekday = n.wd and n.t >= h.start_time and n.t < h.end_time)
       or (h.end_time < h.start_time and ((h.weekday = n.wd and n.t >= h.start_time)
                                          or ((h.weekday + 1) % 7 = n.wd and n.t < h.end_time)))))
$$;

-- Preferências da vitrine (0040) + aberta 24h.
create or replace function vitrine_prefs(p_business uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('show_order_number', b.show_order_number, 'always_open', b.always_open)
    from businesses b where b.id = p_business
$$;
grant execute on function vitrine_prefs(uuid) to anon, authenticated;
