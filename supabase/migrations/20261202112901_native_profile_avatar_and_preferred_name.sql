create table matchapp_account.identity_portraits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  avatar text not null check (avatar in ('mystery','ocean','fantasy','space','romance','adventure'))
);
alter table matchapp_account.identity_portraits enable row level security;
revoke all on matchapp_account.identity_portraits from public, anon, authenticated;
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
        'phone',coalesce(a.contact_phone,nullif(u.phone,'')), 'email',u.email,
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
create function matchapp_account.save_identity(p_nickname text, p_avatar text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  chosen_name text := btrim(p_nickname);
begin
  if actor is null or not exists(select 1 from auth.users where id=actor and not coalesce(is_anonymous,false)) then
    raise exception 'Sign in required' using errcode='42501';
  end if;
  if chosen_name is null or char_length(chosen_name) not between 1 and 60 or chosen_name ~ '[[:cntrl:]]'
     or p_avatar is null or p_avatar not in ('mystery','ocean','fantasy','space','romance','adventure') then
    raise exception 'Invalid profile identity' using errcode='22023';
  end if;
  insert into public.profiles(id,nickname) values(actor,chosen_name)
    on conflict(id) do update set nickname=excluded.nickname;
  update matchapp_account.preferences set avatar=p_avatar where user_id=actor;
  if not found then
    insert into matchapp_account.identity_portraits(user_id,avatar) values(actor,p_avatar)
       on conflict(user_id) do update set avatar=excluded.avatar;
  end if;
  return matchapp_account.read_profile();
end $$;
create function public.save_native_profile_identity(p_nickname text, p_avatar text)
returns jsonb language sql security invoker set search_path = ''
as $$ select matchapp_account.save_identity(p_nickname,p_avatar) $$;
revoke all on function matchapp_account.save_identity(text,text),public.save_native_profile_identity(text,text) from public,anon;
grant execute on function matchapp_account.save_identity(text,text),public.save_native_profile_identity(text,text) to authenticated;
