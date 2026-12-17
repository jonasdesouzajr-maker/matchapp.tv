-- Staged only. Apply using the owner of the current MatchApp account and billing migrations.
-- Device keys and client IPs are hashed in the trusted Edge handler. Only that handler
-- resolves guardian access tokens. Never accept an owner ID sent in a client body.


create schema matchapp_family;
revoke all on schema matchapp_family from public, anon, authenticated, service_role;

create table matchapp_family.pairs (
    pair_id uuid primary key default gen_random_uuid(),
    device_hash bytea not null unique check (octet_length(device_hash) = 32),
    owner_id uuid unique references auth.users(id) on delete cascade,
    code_hash bytea unique check (octet_length(code_hash) = 32),
    state text not null check (state in ('waiting','pending','active')),
    expires_at timestamptz not null,
    match_limit integer not null default 0 check (match_limit between 0 and 1000),
    credit_limit integer not null default 0 check (credit_limit between 0 and 1000),
    matches_used integer not null default 0 check (matches_used between 0 and 1000),
    credits_used integer not null default 0 check (credits_used between 0 and 1000),
    check ((state='waiting') = (owner_id is null)),
    check ((state='waiting') = (code_hash is not null)),
    check (state='active' or match_limit+credit_limit+matches_used+credits_used=0)
);
create index family_expiry on matchapp_family.pairs(expires_at);

-- One ID namespace per pair. A replay cannot reset a counter or restore an old cap.
-- No child profile, question, title, IP, plaintext code, account token or device secret.
create table matchapp_family.requests (
    pair_id uuid not null references matchapp_family.pairs(pair_id) on delete cascade,
    request_id uuid not null,
    operation text not null check (operation in ('match','ask_ai','allowance')),
    match_cap integer,
    credit_cap integer,
    denial text check (denial in ('allowance_exhausted','insufficient_balance')),
    primary key(pair_id,request_id)
);
alter table matchapp_family.pairs enable row level security;
alter table matchapp_family.requests enable row level security;
revoke all on all tables in schema matchapp_family from public, anon, authenticated, service_role;

create function matchapp_family.reject_request(reason text) returns jsonb
language sql immutable set search_path='' as $$
    select jsonb_build_object('ok',false,'allowed',false,'error',reason)
$$;

-- Purchased_matches includes some free awards. Credits may include welcome bonuses.
-- Require the exact fulfilled receipt (owner, session, product and size) for each
-- positive increment. Count ALL spending against paid units first. max(reverse sum)
-- implements a zero floor after each debit, so old spending never eats a later pack.
-- A refund, promotional grant, unverified purchase or Pro plan never creates capacity.
-- Ledger stripe_event_id is unique in each production ledger. Clamp to current balances.
create function matchapp_family.paid(p_owner uuid)
returns table(matches integer,credits integer)
language sql stable set search_path='' as $$
    with flow as (
        select 'match' as kind, l.id,
               case when r.plan in ('matches_5','matches_25','matches_50')
                         and r.plan='matches_'||l.delta::text then l.delta
                    else least(l.delta,0) end as change
          from public.match_pack_ledger l
          left join match_private.billing_receipts r
            on r.session_id=l.stripe_event_id and r.user_id=l.user_id and r.plan=l.pack
         where l.user_id=p_owner
        union all
        select 'ask_ai', l.id,
               case when r.plan in ('credits_25','credits_75','credits_200','credits_500')
                         and r.plan='credits_'||l.delta::text and l.reason='purchase' then l.delta
                    else least(l.delta,0) end
          from public.credit_ledger l
          left join match_private.billing_receipts r
            on r.session_id=l.stripe_event_id and r.user_id=l.user_id and r.plan=l.pack
         where l.user_id=p_owner
    ), running as (
        select kind, sum(change) over(partition by kind order by id desc rows unbounded preceding) as units
          from flow
    ), totals as (
        select greatest(0,max(units) filter(where kind='match')) as m,
               greatest(0,max(units) filter(where kind='ask_ai')) as c from running
    )
    select greatest(0,least(coalesce(p.purchased_matches,0),t.m))::integer,
           greatest(0,least(coalesce(p.credits,0),t.c))::integer
      from public.profiles p cross join totals t where p.id=p_owner
$$;

create function matchapp_family.eligible(p_owner uuid) returns boolean
language sql stable set search_path='' as $$
    select exists (
        select 1 from auth.users u join public.profiles p on p.id=u.id
         where u.id=p_owner and u.is_anonymous is false
           and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
           and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
           and not exists (select 1 from public.account_deletion_requests d
                            where d.user_id=u.id and d.purged_at is null)
    )
$$;

create function public.family_bridge(
    p_action text, p_user_id uuid default null, p_key_hash text default null,
    p_code text default null, p_matches integer default null, p_credits integer default null,
    p_request_id uuid default null, p_kind text default null, p_bucket text default null,
    p_pair_id uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
    adult boolean := p_action in ('account','link','allowance','revoke');
    dev bytea;
    current_pair matchapp_family.pairs%rowtype;
    prior matchapp_family.requests%rowtype;
    actor uuid;
    code text := '';
    entropy bytea;
    attempts int;
    channel text;
    verified_m integer := 0;
    verified_c integer := 0;
    new_balance integer;
    reply jsonb;
    denial_reason text;
    replayed boolean := false;
begin
    if p_action is null or p_action not in ('start','link','account','status','confirm','allowance','revoke','unlink','consume')
       or p_bucket is null or p_bucket !~ '^[0-9a-f]{64}$'
       or (p_key_hash is not null and (adult or p_key_hash !~ '^[0-9a-f]{64}$'))
       or (not adult and (p_user_id is not null or p_key_hash is null))
       or (p_action in ('status','confirm','allowance','revoke','unlink','consume')) <> (p_pair_id is not null)
       or (p_action in ('allowance','consume')) <> (p_request_id is not null)
       or (p_action='allowance') <> (p_matches is not null)
       or (p_action='allowance') <> (p_credits is not null)
       or p_matches not between 0 and 1000 or p_credits not between 0 and 1000
       or (p_action='consume') <> (p_kind is not null)
       or p_kind not in ('match','ask_ai')
       or (p_action='link') <> (p_code is not null) or p_code !~ '^[A-HJ-NP-Z2-9]{10}$'
    then return matchapp_family.reject_request('invalid_request'); end if;
    if adult and p_user_id is null then return matchapp_family.reject_request('not_authenticated'); end if;

    -- Trusted ingress bucket + actor bucket. Device hashes cannot bypass the network cap.
    channel := case when p_action in ('status','account') then 'read' else p_action end;
    attempts := case channel when 'start' then 5 when 'link' then 5 when 'read' then 60
                            when 'consume' then 30 else 15 end;
    if (public.check_ai_rate_limit('family:net:'||channel||':'||p_bucket,attempts*2)->>'allowed') is distinct from 'true'
       or (public.check_ai_rate_limit('family:actor:'||channel||':'||
           coalesce(p_key_hash,encode(sha256(uuid_send(p_user_id)),'hex')),attempts)->>'allowed') is distinct from 'true'
    then return matchapp_family.reject_request('rate_limited'); end if;
    if adult and not matchapp_family.eligible(p_user_id)
       then return matchapp_family.reject_request('not_authenticated'); end if;
    dev := decode(p_key_hash,'hex');

    if p_action='start' then
        perform pg_advisory_xact_lock(hashtextextended('family:device:'||p_key_hash,0));
        -- Opportunistic bounded cleanup; expired rows can never authorize another use.
        delete from matchapp_family.pairs where pair_id in (
            select pair_id from matchapp_family.pairs where expires_at<=clock_timestamp()
             order by expires_at limit 8 for update skip locked
        );
        delete from matchapp_family.pairs where device_hash=dev
          and (expires_at<=clock_timestamp() or state='waiting');
        -- Ten unbiased 5-bit characters from fresh random entropy, never persisted in clear.
        entropy := sha256(uuid_send(gen_random_uuid()));
        for i in 0..9 loop
            code := code||substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789',1+(get_byte(entropy,i)&31),1);
        end loop;
        insert into matchapp_family.pairs(device_hash,code_hash,state,expires_at)
        values(dev,sha256(convert_to(code,'UTF8')),'waiting',clock_timestamp()+interval '10 minutes')
        on conflict do nothing returning * into current_pair;
        if not found then return matchapp_family.reject_request('already_linked'); end if;
    elsif p_action='link' then
        perform pg_advisory_xact_lock(hashtextextended('family:owner:'||p_user_id::text,0));
        delete from matchapp_family.pairs where owner_id=p_user_id and expires_at<=clock_timestamp();
        if exists(select from matchapp_family.pairs where owner_id=p_user_id)
           then return matchapp_family.reject_request('already_linked'); end if;
        update matchapp_family.pairs set state='pending',owner_id=p_user_id,code_hash=null
         where code_hash=sha256(convert_to(p_code,'UTF8')) and state='waiting' and expires_at>clock_timestamp()
         returning * into current_pair;
        if not found then return matchapp_family.reject_request('invalid_code'); end if;
    else
        -- Serialize changes, replays, expiration and revocation by pair before wallet work.
        select * into current_pair from matchapp_family.pairs
         where (p_action='account' or pair_id=p_pair_id)
           and ((adult and owner_id=p_user_id) or (not adult and device_hash=dev)) for update;
        if current_pair.pair_id is not null and (current_pair.expires_at<=clock_timestamp()
           or (current_pair.owner_id is not null and not matchapp_family.eligible(current_pair.owner_id)))
        then
            delete from matchapp_family.pairs where pair_id=current_pair.pair_id;
            current_pair := null;
        end if;
        if p_action in ('revoke','unlink') then
            -- Repeated revocation is harmless. A stale request for an old pair
            -- must not tell an owner that their newer pairing has been disabled.
            if current_pair.pair_id is null and exists (
                select 1 from matchapp_family.pairs
                 where ((adult and owner_id=p_user_id) or (not adult and device_hash=dev))
                   and expires_at>clock_timestamp()
            ) then return matchapp_family.reject_request('not_linked'); end if;
            delete from matchapp_family.pairs where pair_id=current_pair.pair_id;
            current_pair := null;
        elsif current_pair.pair_id is null and p_action not in ('status','account') then
            return matchapp_family.reject_request('not_linked');
        elsif p_action='confirm' and current_pair.state='pending' then
            update matchapp_family.pairs set state='active',expires_at=clock_timestamp()+interval '90 days'
             where pair_id=current_pair.pair_id returning * into current_pair;
        elsif p_action in ('confirm','allowance','consume') and current_pair.state<>'active' then
            return matchapp_family.reject_request('not_active');
        end if;
    end if;

    actor := coalesce(p_user_id,current_pair.owner_id);
    if p_action in ('allowance','consume') then
        select * into prior from matchapp_family.requests
         where pair_id=current_pair.pair_id and request_id=p_request_id;
        replayed := found;
        if replayed and (prior.operation<>coalesce(p_kind,p_action)
           or prior.match_cap is distinct from p_matches or prior.credit_cap is distinct from p_credits)
           then return matchapp_family.reject_request('request_conflict'); end if;
        if replayed and prior.denial is not null then return matchapp_family.reject_request(prior.denial); end if;
    end if;

    if p_action='consume' and not replayed then
        -- The adult app locks the same row for its purchases and debits.
        perform 1 from public.profiles where id=actor for update;
        if not found or current_pair.expires_at<=clock_timestamp() or not matchapp_family.eligible(actor)
           then return matchapp_family.reject_request('not_linked'); end if;
    end if;
    if adult or current_pair.state='active' then
        select matches,credits into verified_m,verified_c from matchapp_family.paid(actor);
        if not found then return matchapp_family.reject_request('not_linked'); end if;
    end if;

    if p_action in ('allowance','consume') and not replayed then
        if p_action='allowance' then
            update matchapp_family.pairs set match_limit=p_matches,credit_limit=p_credits
             where pair_id=current_pair.pair_id returning * into current_pair;
        elsif (p_kind='match' and current_pair.matches_used>=current_pair.match_limit)
           or (p_kind='ask_ai' and current_pair.credits_used>=current_pair.credit_limit)
        then denial_reason := 'allowance_exhausted';
        elsif (p_kind='match' and verified_m<1) or (p_kind='ask_ai' and verified_c<1)
        then denial_reason := 'insufficient_balance';
        elsif p_kind='match' then
            update public.profiles set purchased_matches=purchased_matches-1
             where id=actor and purchased_matches>0 returning purchased_matches into strict new_balance;
            insert into public.match_pack_ledger(user_id,delta,balance,pack)
            values(actor,-1,new_balance,'family_match_use');
            update matchapp_family.pairs set matches_used=matches_used+1
             where pair_id=current_pair.pair_id returning * into current_pair;
            verified_m := verified_m-1;
        else
            update public.profiles set credits=credits-1 where id=actor and credits>0
             returning credits into strict new_balance;
            insert into public.credit_ledger(user_id,delta,balance,reason,pack)
            values(actor,-1,new_balance,'ask_ai','family_credit_use');
            update matchapp_family.pairs set credits_used=credits_used+1
             where pair_id=current_pair.pair_id returning * into current_pair;
            verified_c := verified_c-1;
        end if;
        insert into matchapp_family.requests(pair_id,request_id,operation,match_cap,credit_cap,denial)
        values(current_pair.pair_id,p_request_id,coalesce(p_kind,p_action),p_matches,p_credits,denial_reason);
        if denial_reason is not null then return matchapp_family.reject_request(denial_reason); end if;
    end if;

    reply := jsonb_build_object(
        'ok',true,'state',coalesce(current_pair.state,'unlinked'),'pair_id',current_pair.pair_id,
        'expires_at',floor(extract(epoch from current_pair.expires_at))::bigint,
        'match_limit',coalesce(current_pair.match_limit,0),'credit_limit',coalesce(current_pair.credit_limit,0),
        'matches_used',coalesce(current_pair.matches_used,0),'credits_used',coalesce(current_pair.credits_used,0),
        'matches_remaining',greatest(0,least(verified_m,coalesce(current_pair.match_limit-current_pair.matches_used,0))),
        'credits_remaining',greatest(0,least(verified_c,coalesce(current_pair.credit_limit-current_pair.credits_used,0))));
    if adult then reply := reply||jsonb_build_object('available_matches',verified_m,'available_credits',verified_c); end if;
    if p_action='start' then reply := reply||jsonb_build_object('code',code); end if;
    if p_action='consume' then
        reply := reply||jsonb_build_object('allowed',true,'request_id',p_request_id,'kind',p_kind,'replayed',replayed);
    end if;
    return reply;
end
$$;

revoke all on all functions in schema matchapp_family from public, anon, authenticated, service_role;
revoke all on function public.family_bridge(text,uuid,text,text,integer,integer,uuid,text,text,uuid)
    from public, anon, authenticated;
grant execute on function public.family_bridge(text,uuid,text,text,integer,integer,uuid,text,text,uuid)
    to service_role;

