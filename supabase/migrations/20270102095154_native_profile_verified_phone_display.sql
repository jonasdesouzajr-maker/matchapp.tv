-- Existing Android clients consume this account-scoped JSON. Only format
-- a verified Auth fallback. Never promote a saved contact to a login.
do $guard$
begin
  if to_regprocedure('matchapp_account.read_profile()') is null
    or not exists (
      select 1 from pg_proc
      where oid='matchapp_account.read_profile()'::regprocedure
        and prosecdef and provolatile='s'
        and position($prior$coalesce(a.contact_phone,nullif(u.phone,''))$prior$ in prosrc)>0
    ) then raise exception 'Unexpected profile reader. Review before applying.'; end if;
end
$guard$;

CREATE OR REPLACE FUNCTION matchapp_account.read_profile()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    select jsonb_build_object(
        'name', coalesce(nullif(p.full_name,''), nullif(u.raw_user_meta_data->>'full_name',''), nullif(u.raw_user_meta_data->>'name','')),
        'nickname',p.nickname,'country',coalesce(a.residence,p.country),'dob',birth.d,
        'age',extract(year from age(current_date,birth.d))::integer,
        'lockedBirth', coalesce(p.profile_locked,false) and birth.d is not null,
        'phone',coalesce(a.contact_phone,case
            when u.phone_confirmed_at is not null and u.phone ~ '^[1-9][0-9]{7,14}$'
                then '+' || u.phone
            else nullif(u.phone,'') end), 'email',u.email,
        'avatar',coalesce(a.avatar, identity.avatar, (array['mystery','ocean','fantasy','space','romance','adventure'])[1+get_byte(uuid_send(u.id),15)%6]),
        'identityChosen', (a.user_id is not null or identity.user_id is not null),'genres',coalesce(to_jsonb(a.genres),'[]'::jsonb),'complete',a.user_id is not null,
        'pro',matchapp_private.pro_state(u.id),'lifetime',public.owns_play_lifetime_adfree(u.id),
        'subscription', (select jsonb_build_object('product',e.product_id,'provider',e.provider,'status',e.status,
            'expires',floor(extract(epoch from e.expires_at)*1000)::bigint,'renews',e.auto_renew,
            'cancelAtEnd',e.cancel_at_period_end)
            from matchapp_private.pro_entitlements e where e.user_id=u.id and e.product_verified
            order by (e.paid and e.status in ('active','canceled') and e.expires_at>now()) desc nulls last,
                e.expires_at desc nulls last,e.verified_at desc limit 1))
    from auth.users u left join public.profiles p on p.id=u.id
    left join matchapp_account.preferences a on a.user_id=u.id
    left join matchapp_account.identity_portraits identity on identity.user_id=u.id
    cross join lateral (select matchapp_account.birth_date(p.dob) as d) birth
    where u.id=auth.uid() and not coalesce(u.is_anonymous,false);
$function$;
