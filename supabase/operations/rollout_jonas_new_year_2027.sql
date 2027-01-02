-- Owner only. Replace the final COMMIT with ROLLBACK for a rehearsal.
-- The unique rollout marker freezes the cohort even if a retry happens later.
-- A concurrent profile change can raise a serialization failure. In that case
-- the entire transaction rolls back and can be retried.
begin isolation level repeatable read;
set local lock_timeout = '3s';
set local statement_timeout = '25s';
do $campaign$
declare
    eligible_count bigint;
    granted_count bigint;
    notice_count bigint;
begin
    insert into matchapp_rpc_private.jonas_new_year_2027_rollout (singleton)
        values (true) on conflict (singleton) do nothing;
    if not found then return; end if;

    select count(*) into eligible_count from public.profiles p
        where matchapp_family.eligible(p.id);
    if eligible_count = 0 then raise exception 'No eligible accounts for the Jonas gift'; end if;
    if exists (select 1 from public.credit_ledger where reason = 'jonas_new_year_2027') then
        raise exception 'Pre-existing Jonas gift ledger entries need reconciliation';
    end if;

    -- One profile update, one promotional ledger entry and one private
    -- receipt per recipient. No Stripe receipt, Kids allowance or Match units.
    with credited as (
        update public.profiles p set credits = p.credits + 30
          where matchapp_family.eligible(p.id)
          returning p.id, p.credits
    ), recorded as (
        insert into public.credit_ledger (user_id, delta, balance, reason, pack, stripe_event_id)
            select id, 30, credits, 'jonas_new_year_2027', 'promotional_ai_30', null from credited
            returning user_id, id
    )
    insert into matchapp_rpc_private.jonas_new_year_2027_receipts (user_id, ledger_id)
        select user_id, id from recorded;
    get diagnostics granted_count = row_count;
    if granted_count <> eligible_count then raise exception 'Incomplete Jonas gift rollout'; end if;

    -- The worker queues a delivery if either sent_at field is NULL. Use
    -- non-finite suppression markers, not fabricated delivery timestamps.
    -- Keep read_at unset so the ordinary in-app bell shows the gift once.
    insert into match_private.user_notifications
        (user_id, kind, title, body, href, payload, dedupe_key, push_sent_at, email_sent_at)
        select user_id, 'account', 'Happy 2027! 🎁',
            'We’ve added 30 free Ask Jonas credits to your account. Try a book recommendation or compare two products.',
            '', jsonb_build_object('campaign','jonas_new_year_2027','credits',30),
            'jonas_new_year_2027', '-infinity'::timestamptz, '-infinity'::timestamptz
        from matchapp_rpc_private.jonas_new_year_2027_receipts;
    get diagnostics notice_count = row_count;
    if notice_count <> granted_count then raise exception 'Incomplete Jonas gift notices'; end if;
    update matchapp_rpc_private.jonas_new_year_2027_rollout
        set recipient_count = granted_count where singleton;
end
$campaign$;
select started_at, recipient_count, recipient_count * 30 as total_credits
    from matchapp_rpc_private.jonas_new_year_2027_rollout where singleton;
commit;
