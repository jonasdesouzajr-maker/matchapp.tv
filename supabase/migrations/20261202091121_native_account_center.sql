create schema matchapp_account;
revoke all on schema matchapp_account from public, anon, authenticated;
grant usage on schema matchapp_account to authenticated;

create table matchapp_account.preferences (
    user_id uuid primary key references auth.users(id) on delete cascade,
    residence text not null check (residence ~ '^[A-Z]{2}$'),
    contact_phone text check (contact_phone ~ '^\+[1-9][0-9]{7,14}$'),
    avatar text not null check (avatar in ('mystery','ocean','fantasy','space','romance','adventure')),
    genres text[] not null,
    completed_at timestamptz not null default now()
);
alter table matchapp_account.preferences enable row level security;
revoke all on matchapp_account.preferences from public, anon, authenticated;

create function matchapp_account.birth_date(value text) returns date
language plpgsql immutable set search_path='' as $$
declare d date;
begin
    if value ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$' then
        d := to_date(value,'DD/MM/YYYY');
        if to_char(d,'DD/MM/YYYY') = value then return d; end if;
    elsif value ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return value::date;
    end if;
    return null;
exception when datetime_field_overflow or invalid_datetime_format then return null;
end $$;

create function matchapp_account.read_profile() returns jsonb
language sql stable security definer set search_path='' as $$
    select jsonb_build_object(
        'name', coalesce(nullif(p.full_name,''), nullif(u.raw_user_meta_data->>'full_name',''), nullif(u.raw_user_meta_data->>'name','')),
        'nickname',p.nickname,'country',coalesce(a.residence,p.country),'dob',birth.d,
        'age',extract(year from age(current_date,birth.d))::integer,
        'lockedBirth', coalesce(p.profile_locked,false) and birth.d is not null,
        'phone',coalesce(a.contact_phone,nullif(u.phone,'')), 'email',u.email,
        'avatar',a.avatar,'genres',coalesce(to_jsonb(a.genres),'[]'::jsonb),'complete',a.user_id is not null,
        'pro',matchapp_private.pro_state(u.id),'lifetime',public.owns_play_lifetime_adfree(u.id),
        'subscription', (select jsonb_build_object('product',e.product_id,'provider',e.provider,'status',e.status,
            'expires',floor(extract(epoch from e.expires_at)*1000)::bigint,'renews',e.auto_renew,
            'cancelAtEnd',e.cancel_at_period_end)
            from matchapp_private.pro_entitlements e where e.user_id=u.id and e.product_verified
            order by (e.paid and e.status in ('active','canceled') and e.expires_at>now()) desc nulls last,
                e.expires_at desc nulls last,e.verified_at desc limit 1))
    from auth.users u left join public.profiles p on p.id=u.id
    left join matchapp_account.preferences a on a.user_id=u.id
    cross join lateral (select matchapp_account.birth_date(p.dob) as d) birth
    where u.id=auth.uid() and not coalesce(u.is_anonymous,false);
$$;

create function matchapp_account.save_profile(p_nickname text,p_country text,p_dob date,p_phone text,p_avatar text,p_genres text[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
    actor uuid := auth.uid();
    prof public.profiles%rowtype;
    named text := btrim(p_nickname);
    old_birth date;
    country_list constant text[] := string_to_array('AD,AE,AF,AG,AI,AL,AM,AO,AQ,AR,AS,AT,AU,AW,AX,AZ,BA,BB,BD,BE,BF,BG,BH,BI,BJ,BL,BM,BN,BO,BQ,BR,BS,BT,BV,BW,BY,BZ,CA,CC,CD,CF,CG,CH,CI,CK,CL,CM,CN,CO,CR,CU,CV,CW,CX,CY,CZ,DE,DJ,DK,DM,DO,DZ,EC,EE,EG,EH,ER,ES,ET,FI,FJ,FK,FM,FO,FR,GA,GB,GD,GE,GF,GG,GH,GI,GL,GM,GN,GP,GQ,GR,GS,GT,GU,GW,GY,HK,HM,HN,HR,HT,HU,ID,IE,IL,IM,IN,IO,IQ,IR,IS,IT,JE,JM,JO,JP,KE,KG,KH,KI,KM,KN,KP,KR,KW,KY,KZ,LA,LB,LC,LI,LK,LR,LS,LT,LU,LV,LY,MA,MC,MD,ME,MF,MG,MH,MK,ML,MM,MN,MO,MP,MQ,MR,MS,MT,MU,MV,MW,MX,MY,MZ,NA,NC,NE,NF,NG,NI,NL,NO,NP,NR,NU,NZ,OM,PA,PE,PF,PG,PH,PK,PL,PM,PN,PR,PS,PT,PW,PY,QA,RE,RO,RS,RU,RW,SA,SB,SC,SD,SE,SG,SH,SI,SJ,SK,SL,SM,SN,SO,SR,SS,ST,SV,SX,SY,SZ,TC,TD,TF,TG,TH,TJ,TK,TL,TM,TN,TO,TR,TT,TV,TW,TZ,UA,UG,UM,US,UY,UZ,VA,VC,VE,VG,VI,VN,VU,WF,WS,YE,YT,ZA,ZM,ZW',',');
begin
    if actor is null or not exists(select 1 from auth.users where id=actor and not coalesce(is_anonymous,false)) then
        raise exception 'Sign in required' using errcode='42501';
    end if;
    if named is null or char_length(named) not between 1 and 60 or named ~ '[[:cntrl:]]' or p_country is null or not (p_country=any(country_list))
        or p_dob is null or p_dob>current_date or p_dob < (current_date-interval '120 years')::date
        or (nullif(trim(p_phone),'') is not null and trim(p_phone) !~ '^\+[1-9][0-9]{7,14}$')
        or p_avatar is null or p_avatar not in ('mystery','ocean','fantasy','space','romance','adventure')
        or p_genres is null or cardinality(p_genres)>6 or array_position(p_genres,null) is not null
        or not (p_genres <@ array['mystery','ocean','fantasy','space','romance','adventure']::text[]) then
        raise exception 'Invalid profile fields' using errcode='22023';
    end if;
    insert into public.profiles(id) values(actor) on conflict(id) do nothing;
    select * into strict prof from public.profiles where id=actor for update;
    old_birth := matchapp_account.birth_date(prof.dob);
    if prof.profile_locked and old_birth is not null and old_birth<>p_dob then raise exception 'Birth date already confirmed' using errcode='22023'; end if;
    update public.profiles set nickname=named,
        full_name=coalesce(nullif(prof.full_name,''),(select coalesce(nullif(raw_user_meta_data->>'full_name',''),named) from auth.users where id=actor)),
        dob=case when prof.profile_locked and old_birth is not null then prof.dob else to_char(p_dob,'DD/MM/YYYY') end,
        country=case when prof.profile_locked and nullif(prof.country,'') is not null then prof.country else p_country end,
        age=extract(year from age(current_date,p_dob))::integer
    where id=actor;
    insert into matchapp_account.preferences(user_id,residence,contact_phone,avatar,genres)
        values(actor,p_country,nullif(trim(p_phone),''),p_avatar,array(select distinct g from unnest(p_genres) g order by g))
        on conflict(user_id) do update set residence=excluded.residence,contact_phone=excluded.contact_phone,avatar=excluded.avatar,genres=excluded.genres;
    return matchapp_account.read_profile();
end $$;

create function public.native_account_profile() returns jsonb language sql stable security invoker set search_path=''
as $$ select matchapp_account.read_profile() $$;
create function public.save_native_account_profile(p_nickname text,p_country text,p_dob date,p_phone text,p_avatar text,p_genres text[]) returns jsonb
language sql security invoker set search_path='' as $$ select matchapp_account.save_profile(p_nickname,p_country,p_dob,p_phone,p_avatar,p_genres) $$;
revoke all on all functions in schema matchapp_account from public,anon,authenticated;
grant execute on function matchapp_account.read_profile(),matchapp_account.save_profile(text,text,date,text,text,text[]) to authenticated;
revoke all on function public.native_account_profile(),public.save_native_account_profile(text,text,date,text,text,text[]) from public,anon,authenticated;
grant execute on function public.native_account_profile(),public.save_native_account_profile(text,text,date,text,text,text[]) to authenticated;

create table matchapp_account.play_orders (
    order_key text primary key check (order_key ~ '^[a-f0-9]{64}$'),
    user_id uuid not null references auth.users(id) on delete cascade,
    product text not null check (product in ('matchapp_pro','matchapp_adfree_lifetime')),
    purchased_at timestamptz not null,
    status text not null check (status in ('processed','refunded','partially_refunded')),
    test boolean not null,
    event_at timestamptz not null
);
create index play_orders_user_date on matchapp_account.play_orders(user_id,purchased_at desc);
alter table matchapp_account.play_orders enable row level security;
revoke all on matchapp_account.play_orders from public,anon,authenticated;
create function public.record_matchapp_play_order(p_order_key text,p_user_id uuid,p_product text,p_purchased_at timestamptz,p_status text,p_test boolean,p_event_at timestamptz)
returns void language sql security definer set search_path='' as $$
    insert into matchapp_account.play_orders as old values(p_order_key,p_user_id,p_product,p_purchased_at,p_status,p_test,p_event_at)
    on conflict (order_key) do update set status=excluded.status,event_at=excluded.event_at
    where old.user_id=excluded.user_id and old.product=excluded.product and old.test=excluded.test
        and old.purchased_at=excluded.purchased_at and old.event_at<=excluded.event_at
        and (old.status<>'refunded' or excluded.status='refunded');
$$;
revoke all on function public.record_matchapp_play_order(text,uuid,text,timestamptz,text,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.record_matchapp_play_order(text,uuid,text,timestamptz,text,boolean,timestamptz) to service_role;

create function matchapp_account.history(p_days integer,p_offset integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; actor uuid:=auth.uid();
begin
    if actor is null or not exists(select from auth.users where id=actor and not coalesce(is_anonymous,false)) then raise exception 'Sign in required' using errcode='42501'; end if;
    if p_days is null or p_days not in (7,30,60,90) or p_offset is null or p_offset < 0 then raise exception 'Invalid period' using errcode='22023'; end if;
    with orders as (
        select purchased_at as at,product,status,test,'play' as provider,order_key as seq from matchapp_account.play_orders where user_id=actor and purchased_at between now()-make_interval(days=>p_days) and now()
        union all
        select delivered_at,plan,'delivered',false,'stripe',session_id from match_private.billing_receipts where user_id=actor and delivered_at between now()-make_interval(days=>p_days) and now()
    ), page as (select * from orders order by at desc,provider,seq limit 31 offset p_offset),
    numbered as (select *,row_number() over(order by at desc,provider,seq) as n from page)
    select jsonb_build_object('orders', coalesce(jsonb_agg(jsonb_build_object('at',floor(extract(epoch from at)*1000)::bigint,'product',product,'status',status,'test',test,'provider',provider) order by n) filter(where n<=30),'[]'::jsonb),'more',count(*)>30) into result from numbered;
    return result;
end $$;
create function public.native_purchase_history(p_days integer,p_offset integer default 0) returns jsonb language sql stable security invoker set search_path=''
as $$ select matchapp_account.history(p_days,p_offset) $$;
revoke all on function matchapp_account.history(integer,integer),public.native_purchase_history(integer,integer) from public,anon,authenticated;
grant execute on function matchapp_account.history(integer,integer),public.native_purchase_history(integer,integer) to authenticated;
