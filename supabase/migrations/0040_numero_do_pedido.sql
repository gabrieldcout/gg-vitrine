-- =====================================================================
-- GG Vitrine — 0040: mostrar ou não o número do pedido pro cliente
--
-- Como aplicar: Supabase > SQL Editor > cole este arquivo inteiro > Run.
-- Pode ser rodado de novo com segurança.
--
-- businesses.show_order_number (padrão: mostra). Desligado, o cliente não vê
-- "Pedido #326" na vitrine nem na mensagem do WhatsApp; o dono continua vendo
-- no painel, no GG Impressora e na comanda.
-- =====================================================================

alter table businesses add column if not exists show_order_number boolean not null default true;
grant update (show_order_number) on businesses to authenticated;

-- Preferências da vitrine que não estão em get_public_business.
create or replace function vitrine_prefs(p_business uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('show_order_number', b.show_order_number)
    from businesses b where b.id = p_business
$$;
grant execute on function vitrine_prefs(uuid) to anon, authenticated;
