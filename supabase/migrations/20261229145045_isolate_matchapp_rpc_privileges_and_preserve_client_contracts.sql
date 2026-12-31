-- Bind the public RPCs to private implementations at definition time.
-- Preserve the original public object IDs, argument names/defaults and allowed client roles.
set local lock_timeout='3s';
set local statement_timeout='25s';
do $harden$
declare
 f record;
 src text;
 signature text;
 pub text;
 helper text;
 parameters text;
 allowed text;
 done integer:=0;
 pri_oid oid;
begin
 if current_user <> 'postgres' then raise exception 'Project owner required'; end if;
 if to_regnamespace('matchapp_rpc_private') is not null then raise exception 'Unexpected existing schema'; end if;
 create schema matchapp_rpc_private authorization postgres;
 revoke all on schema matchapp_rpc_private from public,anon,authenticated,service_role;
 for f in
   select p.oid, p.proname, p.provolatile, p.pronargs, p.prosrc, p.proowner, p.proacl::text as acl, p.proconfig,
   pg_get_functiondef(p.oid) as definition, pg_get_function_arguments(p.oid) as args,
   pg_get_function_identity_arguments(p.oid) as id_args, pg_get_function_result(p.oid) as result_type,
   a.marker, a.guest, a.svc, a.reviewed_acl
   from pg_proc p join (values
    ('activity_stats','df96ce1fdb654211ecb9a97417185463',true,true,'{=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('can_link_phone_for_profile','c03583eb02c69fd7714cea001a8969d3',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('claim_kids_share_reward','c15d7ebedac09cd5a88da208e4054075',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('claim_match_result_share','ffb67493c117ab7fcfefdab41f7a5b14',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('claim_registration_welcome_bonus','16ea49d51ed03921b636da6c80a71cba',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('complete_registration','146b199c45d631d961aac9e811223228',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('consume_ai_action','49b62bb78b0c31c439fec3eb2819eee7',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('consume_credit','3ae464a7937d91a09b8517f21d2f1531',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('consume_kids_action','6b080a23ee8459db17a6ab7d9d872cb2',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('consume_match','e459fc2ca74298973fde0202cbaf0027',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('consume_match_token','32ac1fd1747fc4834c37c10526f08caa',false,true,'{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}'),
    ('create_match_session','d918ac142a55b349e34193460f032b22',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('daily_app_checkin','e43043ded996890e889f87eb45c9de7a',false,false,'{postgres=X/postgres,authenticated=X/postgres}'),
    ('daily_app_checkin_status','4cb90d8df3e8d44c02f385fddf4f8ca6',false,false,'{postgres=X/postgres,authenticated=X/postgres}'),
    ('daily_match_checkin','13d0423ce6b147b0feee7ff0083b73aa',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('get_match_session','37eab884c8e6691528be44c79cf394b7',true,true,'{=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('join_match_session','9ec9844f2fe124bc15249d31159ec9a1',true,true,'{=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('kids_status','3725942043b0bba845ce010fed656c25',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('legacy_reward_status','3b9ca261c2c630e074eb63463fd56482',false,false,'{postgres=X/postgres,authenticated=X/postgres}'),
    ('match_status','46303e192ccc7d821519744c2cc20c7b',true,true,'{=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('match_token_status','9f0a6296dc2a88f6b3dbcb0cf981ddfd',true,true,'{postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres}'),
    ('pro_status','8b8d48743bc10b314bca7158f4354b0e',false,true,'{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}'),
    ('record_ui_error_20261027','98450be86d210024408433c46f94551b',true,true,'{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('record_user_activity','fd4a7a242406567b118549ec18a326ca',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('request_account_deletion','82cfb43b542b9baa7215175804527284',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('save_locked_identity','ba0ecd42c8a10f67e1aa33fb0024bae3',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('save_portfolio','2421f03f63039979af19e4c22b1ce5fb',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('save_user_preference','0a2e3c350b05b7b75e2159b7327ea8f6',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('set_match_session_result','bf4d44f435556a12107bbc0dfe0a7b90',false,true,'{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
    ('site_hits_today','714c1f2a4ddbfb0a1da10423639ff46d',true,true,'{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}')
   ) a(n,marker,guest,svc,reviewed_acl) on a.n=p.proname
   where p.pronamespace='public'::regnamespace and p.prosecdef order by p.proname
 loop
   if md5(f.definition) is distinct from f.marker or f.acl is distinct from f.reviewed_acl
      or f.proowner <> 'postgres'::regrole or f.provolatile not in ('s','v')
      or f.result_type not in ('json','jsonb','boolean','void') then
     raise exception 'RPC was modified since review: %',f.proname;
   end if;
   signature:=format('%I(%s)',f.proname,f.id_args);
   pub:='public.'||signature;
   helper:='matchapp_rpc_private.'||signature;
   src:=regexp_replace(f.definition, '^CREATE OR REPLACE FUNCTION public[.]', 'CREATE FUNCTION matchapp_rpc_private.');
   if src=f.definition then raise exception 'Unexpected definition for %',pub; end if;
   execute src;
   execute format('alter function %s set search_path to %L',helper,'');
   select string_agg('$'||arg::text,', ' order by arg) into parameters from generate_series(1,f.pronargs) arg;
   execute format('create or replace function public.%I(%s) returns %s language sql %s security invoker set search_path to %L begin atomic select matchapp_rpc_private.%I(%s); end',
     f.proname, f.args, f.result_type,case when f.provolatile='s' then 'stable' else 'volatile' end,'',f.proname, coalesce(parameters,''));
   allowed:='authenticated'||case when f.guest then ', anon' else '' end||case when f.svc then ', service_role' else '' end;
   execute format('revoke all on function %s, %s from public, anon, authenticated, service_role',pub,helper);
   execute format('grant execute on function %s, %s to %s',pub,helper,allowed);
   select p.oid into strict pri_oid from pg_proc p where p.pronamespace='matchapp_rpc_private'::regnamespace and p.proname=f.proname and p.prosecdef
        and p.prosrc=f.prosrc and p.proowner=f.proowner and p.provolatile=f.provolatile;
   if not exists(select 1 from pg_proc p where p.oid=f.oid and not p.prosecdef and p.prosqlbody is not null and pg_get_function_arguments(p.oid)=f.args
         and p.provolatile=f.provolatile and pg_get_function_result(p.oid)=f.result_type)
      or exists (select 1 from unnest(array[f.oid,pri_oid]) as r(id) where
         has_function_privilege('anon',r.id,'execute') is distinct from f.guest
         or has_function_privilege('authenticated',r.id,'execute') is not true
         or has_function_privilege('service_role',r.id,'execute') is distinct from f.svc)
      or exists (select 1 from pg_proc p cross join lateral aclexplode(p.proacl) x where p.oid in (f.oid,pri_oid)
         and x.grantee not in ('postgres'::regrole::oid,'anon'::regrole::oid,'authenticated'::regrole::oid,'service_role'::regrole::oid))
      then raise exception 'RPC contract or permissions mismatch: %',pub; end if;
   done:=done+1;
 end loop;
 if done<>30 or has_schema_privilege('anon','matchapp_rpc_private','usage') or has_schema_privilege('authenticated','matchapp_rpc_private','usage')
   or has_schema_privilege('service_role','matchapp_rpc_private','usage') then raise exception 'Private schema guard failed after % routines',done; end if;
declare
 test record;
 app_role text;
 err text;
 checked int := 0;
begin
 if auth.uid() is not null then raise exception 'Run tests without a user identity'; end if;
 foreach app_role in array array['anon','authenticated'] loop
   execute format('set local role %I',app_role);
   for test in select * from (values
   ('activity_stats', 'public.activity_stats()', true, ''),
   ('can_link_phone_for_profile', 'public.can_link_phone_for_profile(NULL::text)', false, ''),
   ('claim_kids_share_reward', 'public.claim_kids_share_reward()', false, ''),
   ('claim_match_result_share', 'public.claim_match_result_share(NULL::text)', false, ''),
   ('claim_registration_welcome_bonus', 'public.claim_registration_welcome_bonus()', false, ''),
   ('complete_registration', 'public.complete_registration(NULL::text, NULL::text, NULL::text, NULL::text, NULL::text, NULL::text, NULL::boolean, NULL::boolean, NULL::boolean)', false, 'Sign in first'),
   ('consume_ai_action', 'public.consume_ai_action()', false, ''),
   ('consume_credit', 'public.consume_credit()', false, ''),
   ('consume_kids_action', 'public.consume_kids_action()', false, ''),
   ('consume_match', 'public.consume_match()', false, ''),
   ('consume_match_token', 'public.consume_match_token(NULL::uuid)', false, ''),
   ('create_match_session', 'public.create_match_session(NULL::text, NULL::jsonb)', false, ''),
   ('daily_app_checkin', 'public.daily_app_checkin()', false, ''),
   ('daily_app_checkin_status', 'public.daily_app_checkin_status()', false, ''),
   ('daily_match_checkin', 'public.daily_match_checkin()', false, ''),
   ('get_match_session', 'public.get_match_session(NULL::text)', true, ''),
   ('join_match_session', 'public.join_match_session(NULL::text, NULL::text, NULL::jsonb)', true, ''),
   ('kids_status', 'public.kids_status()', false, ''),
   ('legacy_reward_status', 'public.legacy_reward_status()', false, ''),
   ('match_status', 'public.match_status()', true, ''),
   ('match_token_status', 'public.match_token_status()', true, ''),
   ('pro_status', 'public.pro_status()', false, ''),
   ('record_ui_error_20261027', 'public.record_ui_error_20261027(NULL::text, NULL::text, NULL::text, NULL::text)', true, ''),
   ('record_user_activity', 'public.record_user_activity(NULL::text)', false, ''),
   ('request_account_deletion', 'public.request_account_deletion()', false, 'Sign in required'),
   ('save_locked_identity', 'public.save_locked_identity(NULL::text, NULL::text, NULL::text, NULL::text)', false, 'Sign in first'),
   ('save_portfolio', 'public.save_portfolio(NULL::jsonb, NULL::jsonb, NULL::jsonb, NULL::jsonb)', false, 'not_authenticated'),
   ('save_user_preference', 'public.save_user_preference(NULL::text, NULL::jsonb)', false, 'Sign in first'),
   ('set_match_session_result', 'public.set_match_session_result(NULL::text, NULL::jsonb)', false, ''),
   ('site_hits_today', 'public.site_hits_today()', true, '')
   ) as t(fn,sqlcall,guest,expected) where guest or app_role='authenticated' loop
    err:='';
    begin
     execute 'select '||test.sqlcall;
     raise exception using errcode='ZX123',message='Roll back the test subtransaction';
    exception
     when sqlstate 'ZX123' then null;
     when sqlstate 'P0001' then err:=sqlerrm;
    end;
    if err is distinct from test.expected then raise exception 'Unexpected result for % as %: %', test.fn, app_role,err; end if;
    checked:=checked+1;
   end loop;
   reset role;
 end loop;
 if checked<>37 then raise exception 'Incorrect test count';end if;
end;
end $harden$;
notify pgrst, 'reload schema';
