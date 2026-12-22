-- =====================================================================
-- GG Vitrine — 0039: produto com quantidade limitada (ex.: encomendas)
--
-- Como aplicar: Supabase > SQL Editor > cole este arquivo inteiro > Run.
-- Pode ser rodado de novo com segurança.
--
-- menu_items.stock_limit: quantas unidades dá pra vender (vazio = sem limite).
-- Conta só o que a loja ACEITOU (pedido Preparando, Pronto ou Entregue):
--   * a vitrine mostra "Restam X" e, chegando a zero, o produto esgota;
--   * pedido novo não pode pedir mais do que resta;
--   * aceitar um pedido que passaria do limite dá erro ("esgotou");
--   * pedido aceito que for cancelado devolve as unidades.
-- =====================================================================

alter table menu_items add column if not exists stock_limit int;
do $$ begin
  alter table menu_items add constraint menu_items_stock_limit_check check (stock_limit is null or stock_limit >= 0);
exception when duplicate_object then null; end $$;

-- Unidades já vendidas (aceitas) de um produto. Sem "stable" de propósito:
-- assim o gatilho enxerga as linhas que o mesmo pedido acabou de gravar.
create or replace function stock_used(p_item uuid) returns int
language sql volatile security definer set search_path = public as $$
  select coalesce(sum(oi.qty), 0)::int
    from order_items oi join orders o on o.id = oi.order_id
   where oi.item_id = p_item and o.status in ('preparando', 'pronto', 'entregue')
$$;
revoke execute on function stock_used(uuid) from public, anon, authenticated;

-- Quanto resta de cada produto com limite (vitrine e painel).
create or replace function menu_stock(p_business uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(i.id, jsonb_build_object(
           'limit', i.stock_limit, 'used', u.used, 'left', greatest(i.stock_limit - u.used, 0))), '{}'::jsonb)
    from menu_items i
    cross join lateral (select stock_used(i.id) as used) u
   where i.business_id = p_business and i.stock_limit is not null
$$;
grant execute on function menu_stock(uuid) to anon, authenticated;

-- Item entrando num pedido (vitrine, venda avulsa, edição): não passa do que resta.
create or replace function check_stock_on_item() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_limit int;
  v_left  int;
begin
  if new.item_id is null then return new; end if;
  select stock_limit into v_limit from menu_items where id = new.item_id;
  if v_limit is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('estoque:' || new.business_id::text));
  v_left := v_limit - stock_used(new.item_id);
  if new.qty > v_left then
    if v_left <= 0 then
      raise exception '"%" esgotou. Tire da sacola pra continuar.', new.name;
    end if;
    raise exception 'Só restam % de "%". Diminua a quantidade na sacola.', v_left, new.name;
  end if;
  return new;
end $$;
drop trigger if exists check_stock_on_item on order_items;
create trigger check_stock_on_item before insert on order_items
  for each row execute function check_stock_on_item();

-- Loja aceitando um pedido: confere se ainda tem unidade de cada produto limitado.
create or replace function check_stock_on_accept() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if old.status in ('preparando', 'pronto', 'entregue') or new.status not in ('preparando', 'pronto', 'entregue') then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('estoque:' || new.business_id::text));
  for r in
    select oi.name, i.stock_limit, sum(oi.qty)::int as qty, stock_used(i.id) as used
      from order_items oi join menu_items i on i.id = oi.item_id
     where oi.order_id = new.id and i.stock_limit is not null
     group by oi.name, i.id, i.stock_limit
  loop
    if r.used + r.qty > r.stock_limit then
      raise exception 'Não dá pra aceitar: "%" esgotou (restam %, o pedido tem %). Recuse o pedido ou edite a quantidade.',
        r.name, greatest(r.stock_limit - r.used, 0), r.qty;
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists check_stock_on_accept on orders;
create trigger check_stock_on_accept before update of status on orders
  for each row execute function check_stock_on_accept();
