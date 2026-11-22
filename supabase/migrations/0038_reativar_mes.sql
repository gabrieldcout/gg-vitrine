-- =====================================================================
-- GG Vitrine — 0038: "Reativar 1 mês" no admin (cliente pagou PIX direto)
--
-- Como aplicar: Supabase > SQL Editor > cole este arquivo inteiro > Run.
-- Pode ser rodado de novo com segurança.
--
-- O botão "Reativar" só mudava o status da vitrine; a assinatura continuava
-- vencida e a rotina diária (billing_daily) bloqueava de novo no dia seguinte.
-- Agora o admin registra o pagamento e a conta fica liberada por 1 mês inteiro:
--   * a cobrança passa a ser manual (sai do Asaas no nosso banco, então
--     fatura vencida antiga do Asaas não bloqueia mais);
--   * faturas em aberto antigas viram "cancelada" aqui;
--   * lança o pagamento como pago e estende a validade em N meses;
--   * reativa todas as vitrines do dono.
-- =====================================================================

create or replace function admin_reactivate_month(p_owner uuid, p_amount numeric default null,
                                                  p_months int default 1, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sub subscriptions;
begin
  perform assert_platform_admin();

  select * into v_sub from subscriptions where owner_id = p_owner;
  if not found then
    insert into subscriptions (owner_id, plan_id, status) values (p_owner, 'solo', 'pending_payment')
    returning * into v_sub;
  end if;

  -- Pagamento por fora: desliga do Asaas (avisos antigos de lá passam a ser ignorados).
  update subscriptions
     set gateway = null, gateway_subscription_id = null,
         trial_until = null,                         -- não usa mais a data do teste no bloqueio
         current_period_end = case when status in ('active', 'trialing') then current_period_end end
   where id = v_sub.id;
  update payments set status = 'canceled'
   where subscription_id = v_sub.id and status in ('pending', 'overdue');

  perform admin_register_payment(p_owner,
    coalesce(p_amount, (select effective_price(s) from subscriptions s where s.id = v_sub.id), 0),
    greatest(coalesce(p_months, 1), 1), 'pix', coalesce(p_note, 'PIX direto (reativado pelo admin)'));

  update businesses set status = 'approved', status_reason = null, billing_blocked = false,
                        approved_at = coalesce(approved_at, now())
   where created_by = p_owner and status in ('approved', 'blocked');

  return jsonb_build_object('ok', true,
    'until', (select current_period_end from subscriptions where id = v_sub.id));
end $$;
revoke execute on function admin_reactivate_month(uuid, numeric, int, text) from public, anon;
grant execute on function admin_reactivate_month(uuid, numeric, int, text) to authenticated;
