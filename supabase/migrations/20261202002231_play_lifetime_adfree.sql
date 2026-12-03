create table matchapp_private.play_lifetime_purchases (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  user_id uuid not null references public.profiles(id) on delete cascade,
  state text not null check (state in ('verified', 'active', 'revoked')),
  test_purchase boolean not null,
  verified_at timestamptz not null default now()
);

create index play_lifetime_active_owner on matchapp_private.play_lifetime_purchases(user_id)
  where state = 'active' and not test_purchase;

alter table matchapp_private.play_lifetime_purchases enable row level security;
revoke all on matchapp_private.play_lifetime_purchases from public, anon, authenticated;
grant select, insert, update on matchapp_private.play_lifetime_purchases to service_role;

create function public.get_play_lifetime_purchase(p_token_hash text)
returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(p)
  from matchapp_private.play_lifetime_purchases p
  where p.token_hash = p_token_hash
$$;

create function public.owns_play_lifetime_adfree(p_user_id uuid)
returns boolean language sql stable set search_path = '' as $$
  select coalesce((select p.ad_free_purchased from public.profiles p where p.id = p_user_id), false)
    or exists (
      select 1 from matchapp_private.play_lifetime_purchases p
      where p.user_id = p_user_id and p.state = 'active' and not p.test_purchase
    )
$$;

create function public.record_play_lifetime_purchase(
  p_token_hash text, p_user_id uuid, p_state text, p_test_purchase boolean
) returns jsonb language plpgsql set search_path = '' as $$
declare
  result_state text;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' or p_user_id is null
      or p_state is null or p_state not in ('verified', 'active', 'revoked') or p_test_purchase is null then
    raise exception 'Invalid verified lifetime purchase' using errcode = '22023';
  end if;

  insert into matchapp_private.play_lifetime_purchases as existing (token_hash, user_id, state, test_purchase)
  values (p_token_hash, p_user_id, p_state, p_test_purchase)
  on conflict (token_hash) do update
    set state = case
          when existing.state = 'revoked' then 'revoked'
          when existing.state = 'active' and excluded.state = 'verified' then 'active'
          else excluded.state
        end,
        verified_at = now()
    where existing.user_id = excluded.user_id and existing.test_purchase = excluded.test_purchase
  returning state into result_state;

  if not found then return jsonb_build_object('ok', false, 'reason', 'ownership_conflict'); end if;
  return jsonb_build_object('ok', true, 'state', result_state);
end;
$$;

revoke all on function public.get_play_lifetime_purchase(text) from public, anon, authenticated;
revoke all on function public.owns_play_lifetime_adfree(uuid) from public, anon, authenticated;
revoke all on function public.record_play_lifetime_purchase(text, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.get_play_lifetime_purchase(text) to service_role;
grant execute on function public.owns_play_lifetime_adfree(uuid) to service_role;
grant execute on function public.record_play_lifetime_purchase(text, uuid, text, boolean) to service_role;

-- Keep the existing function, payment rules, grants and recurring entitlement
-- calculation. The only change to the shared state is the verified AdFree source.
do $lifetime_pro_state$
declare
  definition text := pg_get_functiondef('matchapp_private.pro_state(uuid)'::regprocedure);
  old_expression text := 'v_expiry is not null or coalesce(v_legacy,false)';
  new_expression text := 'v_expiry is not null or coalesce(v_legacy,false) or public.owns_play_lifetime_adfree(p_user_id)';
begin
  if (length(definition) - length(replace(definition, old_expression, ''))) <> length(old_expression)
    or position(new_expression in definition) > 0 then
    raise exception 'Lifetime AdFree pro_state baseline mismatch';
  end if;
  execute replace(definition, old_expression, new_expression);
end;
$lifetime_pro_state$;

-- This window is exclusive to lifetime checkout. It never alters subscription,
-- reward, or public catalog policy. Only a database administrator can grant it.
create table matchapp_private.play_lifetime_qa (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (ends_at > starts_at and ends_at <= starts_at + interval '24 hours')
);
alter table matchapp_private.play_lifetime_qa enable row level security;
revoke all on matchapp_private.play_lifetime_qa from public, anon, authenticated, service_role;
grant select on matchapp_private.play_lifetime_qa to service_role;

create function public.get_play_lifetime_qa_status(p_user_id uuid)
returns text language sql stable set search_path = '' as $qa$
  select coalesce((
    select case
      when now() < q.starts_at or now() >= q.ends_at then 'closed'
      when now() + interval '10 minutes' >= q.ends_at then 'finishing'
      else 'open'
    end from matchapp_private.play_lifetime_qa q where q.user_id = p_user_id
  ), 'none')
$qa$;
revoke all on function public.get_play_lifetime_qa_status(uuid) from public, anon, authenticated;
grant execute on function public.get_play_lifetime_qa_status(uuid) to service_role;