-- STAGED ONLY: do not apply to production until isolated tests, Android integration,
-- review of eligibility, and explicit release-gate verification.
begin;
create table matchapp_private.native_share_reward_config (
 singleton boolean primary key default true check(singleton),
 public_enabled boolean not null default false
);
insert into matchapp_private.native_share_reward_config(singleton,public_enabled) values(true,false);
create table matchapp_private.native_share_reward_cohort (
 user_id uuid primary key,
 granted_at timestamptz not null default now(),
 expires_at timestamptz not null check(expires_at>granted_at and expires_at<=granted_at+interval '24 hours')
);
create table matchapp_private.native_share_receipts (
 request_id uuid primary key,
 user_id uuid not null,
 media_kind text not null check(media_kind in ('movie','tv')),
 tmdb_id bigint not null check(tmdb_id>0),
 attempts int not null default 1 check(attempts between 1 and 3),
 last_attempt timestamptz not null default now(),
 claimed_at timestamptz,
 title_key text,
 check((claimed_at is null)=(title_key is null))
);
create unique index native_share_distinct_media on matchapp_private.native_share_receipts(user_id,media_kind,tmdb_id) where claimed_at is not null;
revoke all on matchapp_private.native_share_reward_config,matchapp_private.native_share_reward_cohort,matchapp_private.native_share_receipts from public,anon,authenticated;
alter table matchapp_private.native_share_reward_config enable row level security;
alter table matchapp_private.native_share_reward_cohort enable row level security;
alter table matchapp_private.native_share_receipts enable row level security;

create function public.native_share_reward_service(p_action text,p_user_id uuid,p_request_id uuid,p_kind text,p_tmdb_id bigint,p_verified_title text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u matchapp_private.token_uses%rowtype; r matchapp_private.native_share_receipts%rowtype;
 p public.profiles%rowtype; recent timestamptz[]; n int; key text; bal int;
begin
 if p_action is null or p_action not in ('prepare','claim') or p_user_id is null or p_request_id is null
    or p_kind is null or p_kind not in ('movie','tv') or p_tmdb_id is null or p_tmdb_id<=0 then
   return jsonb_build_object('ok',false,'reason','invalid_request');
 end if;
 if not exists(select 1 from auth.users a where a.id=p_user_id and not coalesce(a.is_anonymous,false)
   and (a.email_confirmed_at is not null or a.phone_confirmed_at is not null)) then
   return jsonb_build_object('ok',false,'reason','registered_member_required');
 end if;
 if not coalesce((matchapp_private.user_monetization_policy(p_user_id)->>'enabled')::boolean,false) then
   return jsonb_build_object('ok',false,'reason','token_policy_inactive');
 end if;
 if not exists(select 1 from matchapp_private.native_share_reward_config c where c.singleton and c.public_enabled)
 and not exists(select 1 from matchapp_private.native_share_reward_cohort c where c.user_id=p_user_id and c.granted_at<=now() and c.expires_at>now() and c.expires_at<=c.granted_at+interval '24 hours') then
   return jsonb_build_object('ok',false,'reason','promotion_disabled');
 end if;
 -- Same owner profile lock as existing credit issuance; serializes duplicate and threshold decisions.
 select * into p from public.profiles where id=p_user_id for update;
 if not found then return jsonb_build_object('ok',false,'reason','no_profile'); end if;
 select * into u from matchapp_private.token_uses where request_id=p_request_id and user_id=p_user_id for update;
 if not found or u.surface<>'one_match' or u.refunded_at is not null
    or u.created_at<now()-interval '24 hours' or u.created_at>now()
    or u.source not in ('daily','first_match','legacy_daily','reward','purchased') then
   return jsonb_build_object('ok',false,'reason','no_eligible_match_receipt');
 end if;
 select * into r from matchapp_private.native_share_receipts where request_id=p_request_id;
 if found and (r.user_id<>p_user_id or r.media_kind<>p_kind or r.tmdb_id<>p_tmdb_id) then
   return jsonb_build_object('ok',false,'reason','receipt_identity_conflict');
 end if;
 if r.claimed_at is not null or exists(select 1 from matchapp_private.native_share_receipts s
  where s.user_id=p_user_id and s.media_kind=p_kind and s.tmdb_id=p_tmdb_id and s.claimed_at is not null) then
   return jsonb_build_object('ok',true,'granted',false,'reason','already_shared');
 end if;
 select coalesce(array_agg(ts),'{}'::timestamptz[]) into recent
 from unnest(coalesce(p.share_rewards,'{}'::timestamptz[])) ts where ts>now()-interval '6 hours';
 if coalesce(array_length(recent,1),0)>=3 then
   return jsonb_build_object('ok',true,'granted',false,'reason','window_full','remaining_rewards',0);
 end if;
 if p_action='prepare' then
   if r.request_id is null then
      insert into matchapp_private.native_share_receipts(request_id,user_id,media_kind,tmdb_id) values(p_request_id,p_user_id,p_kind,p_tmdb_id);
   elsif r.attempts>=3 or r.last_attempt>now()-interval '10 seconds' then
      return jsonb_build_object('ok',false,'reason','retry_limited');
   else
      update matchapp_private.native_share_receipts set attempts=attempts+1,last_attempt=now() where request_id=p_request_id;
   end if;
   return jsonb_build_object('ok',true,'ready',true);
 end if;
 if r.request_id is null or r.last_attempt<now()-interval '2 minutes' then
   return jsonb_build_object('ok',false,'reason','prepare_required');
 end if;
 -- This title must come from the server-side exact TMDB identity lookup, never a user string.
 key:=match_private.title_key(p_verified_title);
 if key is null or length(key)<1 or length(key)>200 then
   return jsonb_build_object('ok',false,'reason','invalid_verified_title');
 end if;
 insert into match_private.member_match_result_shares(user_id,title_key) values(p_user_id,key) on conflict do nothing;
 if not found then return jsonb_build_object('ok',true,'granted',false,'reason','already_shared'); end if;
 update matchapp_private.native_share_receipts set claimed_at=now(),title_key=key where request_id=p_request_id;
 select count(*) into n from match_private.member_match_result_shares where user_id=p_user_id;
 if n % 3 <> 0 then
   return jsonb_build_object('ok',true,'granted',false,'progress',n%3,'remaining_rewards',3-coalesce(array_length(recent,1),0));
 end if;
 update public.profiles set share_rewards=array_append(recent,now()),purchased_matches=coalesce(purchased_matches,0)+1
 where id=p_user_id returning purchased_matches into bal;
 insert into public.match_pack_ledger(user_id,delta,balance,pack) values(p_user_id,1,bal,'share_reward');
 return jsonb_build_object('ok',true,'granted',true,'progress',0,'remaining_rewards',2-coalesce(array_length(recent,1),0),'purchased_matches',bal);
end $$;
revoke all on function public.native_share_reward_service(text,uuid,uuid,text,bigint,text) from public,anon,authenticated;
grant execute on function public.native_share_reward_service(text,uuid,uuid,text,bigint,text) to service_role;
commit;