-- Additive app check-in v1. Keep the website's original match RPCs and streak
-- logic intact. This migration never enumerates accounts or backfills a bonus.


create schema matchapp_daily;
revoke all on schema matchapp_daily from public, anon, authenticated, service_role;

-- This durable per-account marker remains after spending or refunding a unit.
-- It uses no new index or constraint on the existing live billing ledger.
create table matchapp_daily.ai_claims (
    user_id uuid not null references auth.users(id) on delete cascade,
    claim_day date not null,
    primary key (user_id,claim_day)
);
alter table matchapp_daily.ai_claims enable row level security;
revoke all on table matchapp_daily.ai_claims from public, anon, authenticated, service_role;

-- SECURITY DEFINER wrappers below obtain the sole subject from the signed JWT.
-- Check both current account state and the session, including anonymous upgrades.
create function matchapp_daily.eligible_user() returns uuid
language sql stable set search_path='' as $$
    select u.id from auth.users u
     where u.id=auth.uid() and auth.role()='authenticated'
       and coalesce(auth.jwt()->>'is_anonymous','false')='false'
       and u.is_anonymous is false and u.deleted_at is null
       and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
       and (u.banned_until is null or u.banned_until<=now())
       and not exists (select 1 from public.account_deletion_requests d
                        where d.user_id=u.id and d.purged_at is null)
$$;
revoke all on function matchapp_daily.eligible_user() from public, anon, authenticated, service_role;

-- A status refresh must never check the user in or grant any units.
create function public.daily_app_checkin_status() returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
    actor uuid := matchapp_daily.eligible_user();
    result jsonb;
begin
    if actor is null then
        return jsonb_build_object('ok',false,'authenticated',false,'reason','not_authenticated',
                                  'ai_claimed_today',false,'ai_awarded',0);
    end if;
    select public.daily_match_checkin_status() ||
           jsonb_build_object('ai_claimed_today',exists(
              select 1 from matchapp_daily.ai_claims c
               where c.user_id=actor and c.claim_day=current_date
           ),'ai_awarded',0) ||
           jsonb_strip_nulls(jsonb_build_object('ai_credits',
              (select p.credits from public.profiles p where p.id=actor)))
      into result;
    -- Legacy placeholder rows can have a NULL last_checkin. The original RPC
    -- then emits a JSON null, which is not a Boolean in the Android contract.
    if result->'checked_today'='null'::jsonb then
        result := result || jsonb_build_object('checked_today',false);
    end if;
    return result;
end
$$;

-- Call only on a deliberate claim. The original routine serializes both web
-- and app claims on the same check-in row and handles any missing match delta.
-- A successful web claim does not replace the app's one daily Ask AI unit.
create function public.daily_app_checkin() returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
    actor uuid := matchapp_daily.eligible_user();
    result jsonb;
    awarded integer := 0;
    balance_now integer;
begin
    if actor is null then
        return jsonb_build_object('ok',false,'authenticated',false,'reason','not_authenticated',
                                  'ai_claimed_today',false,'ai_awarded',0);
    end if;

    result := public.daily_match_checkin();
    if (result->'ok') is distinct from 'true'::jsonb or not exists (
        select 1 from public.daily_match_checkins d
         where d.user_id=actor and d.last_checkin=current_date
    ) then
        raise exception 'Daily match check-in could not be confirmed';
    end if;

    insert into matchapp_daily.ai_claims(user_id,claim_day) values (actor,current_date)
    on conflict(user_id,claim_day) do nothing;
    if found then
        update public.profiles set credits=credits+1 where id=actor
         returning credits into strict balance_now;
        -- The credit is promotional. It cannot satisfy receipt-backed Family
        -- allowance criteria, and never changes Kids wallets or subscriptions.
        insert into public.credit_ledger(user_id,delta,balance,reason,pack,stripe_event_id)
        values(actor,1,balance_now,'daily_app_checkin_v1','daily_ai_bonus',null);
        awarded := 1;
    else
        select credits into strict balance_now from public.profiles where id=actor;
    end if;
    return result || jsonb_build_object('ai_claimed_today',true,'ai_awarded',awarded,
                                         'ai_credits',balance_now);
end
$$;

revoke all on function public.daily_app_checkin_status() from public, anon, authenticated, service_role;
revoke all on function public.daily_app_checkin() from public, anon, authenticated, service_role;
grant execute on function public.daily_app_checkin_status() to authenticated;
grant execute on function public.daily_app_checkin() to authenticated;

