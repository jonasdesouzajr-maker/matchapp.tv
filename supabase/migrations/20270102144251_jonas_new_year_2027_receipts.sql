-- Install only. This migration grants no credits and does not alter registration.
-- The owner runs supabase/operations/rollout_jonas_new_year_2027.sql once.
create table matchapp_rpc_private.jonas_new_year_2027_rollout (
    singleton boolean primary key default true check (singleton),
    started_at timestamptz not null default transaction_timestamp(),
    recipient_count bigint not null default 0 check (recipient_count >= 0)
);
create table matchapp_rpc_private.jonas_new_year_2027_receipts (
    user_id uuid primary key references auth.users(id) on delete cascade,
    ledger_id bigint not null unique,
    granted_at timestamptz not null default transaction_timestamp()
);
alter table matchapp_rpc_private.jonas_new_year_2027_rollout enable row level security;
alter table matchapp_rpc_private.jonas_new_year_2027_receipts enable row level security;
revoke all on table matchapp_rpc_private.jonas_new_year_2027_rollout,
    matchapp_rpc_private.jonas_new_year_2027_receipts from public, anon, authenticated, service_role;

-- Only an authenticated recipient can see their own receipt, even after
-- spending the gift. There is no client-callable grant or balance mutation.
create function matchapp_rpc_private.jonas_new_year_2027_received() returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from matchapp_rpc_private.jonas_new_year_2027_receipts r
        where r.user_id = auth.uid()
          and coalesce(auth.jwt()->>'is_anonymous','false') = 'false'
          and matchapp_family.eligible(r.user_id)
    )
$$;
create function public.jonas_new_year_2027_received() returns boolean
language sql stable security invoker set search_path = ''
begin atomic
    select matchapp_rpc_private.jonas_new_year_2027_received();
end;
revoke all on function public.jonas_new_year_2027_received(),
    matchapp_rpc_private.jonas_new_year_2027_received() from public, anon, authenticated, service_role;
grant execute on function public.jonas_new_year_2027_received(),
    matchapp_rpc_private.jonas_new_year_2027_received() to authenticated;
notify pgrst, 'reload schema';
