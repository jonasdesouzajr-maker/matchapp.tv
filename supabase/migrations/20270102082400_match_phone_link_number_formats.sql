-- Keep the authenticated invoker wrapper, permissions and private schema intact.
-- A profile submits E.164. Auth can store the country code without a leading plus.
do $guard$
begin
  if to_regprocedure('matchapp_rpc_private.can_link_phone_for_profile(text)') is null then
    raise exception 'Expected existing isolated phone preflight';
  end if;
end
$guard$;

create or replace function matchapp_rpc_private.can_link_phone_for_profile(candidate_phone text)
returns boolean language sql stable security definer set search_path = ''
as $body$
 select auth.uid() is not null
   and candidate_phone is not null
   and candidate_phone ~ '^[+][1-9][0-9]{7,14}$'
   and not exists (
     select 1 from auth.users u
     where u.id <> auth.uid()
       and (u.phone in (candidate_phone, substr(candidate_phone, 2))
            or u.phone_change in (candidate_phone, substr(candidate_phone, 2)))
   )
$body$;
