create table matchapp_account.pro_discovery_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  double_feature boolean not null default false, hide_watched boolean not null default false
);
alter table matchapp_account.pro_discovery_settings enable row level security;
revoke all on matchapp_account.pro_discovery_settings from public,anon,authenticated;
create function matchapp_account.pro_discovery(p_double_feature boolean,p_hide_watched boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid:=auth.uid(); pro jsonb; remaining bigint; prefs matchapp_account.pro_discovery_settings%rowtype;
begin
 if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
 pro:=matchapp_private.pro_state(actor);
 remaining:=least(300000,greatest(0,coalesce((pro->>'expiresAt')::bigint,0)-floor(extract(epoch from clock_timestamp())*1000)::bigint));
 if remaining<=0 or not (pro->>'active')::boolean then
  if p_double_feature is not null or p_hide_watched is not null then raise exception 'Active subscription required' using errcode='42501'; end if;
  return jsonb_build_object('leaseMs',0,'doubleFeature',false,'hideWatched',false);
 end if;
 if p_double_feature is not null or p_hide_watched is not null then
  insert into matchapp_account.pro_discovery_settings as saved(user_id,double_feature,hide_watched)
   values(actor,coalesce(p_double_feature,false),coalesce(p_hide_watched,false))
   on conflict(user_id) do update set double_feature=coalesce(p_double_feature,saved.double_feature), hide_watched=coalesce(p_hide_watched,saved.hide_watched)
   returning * into prefs;
 else
  select * into prefs from matchapp_account.pro_discovery_settings where user_id=actor;
 end if;
 return jsonb_build_object('leaseMs',remaining,'doubleFeature',coalesce(prefs.double_feature,false),'hideWatched',coalesce(prefs.hide_watched,false));
end $$;
create function public.native_pro_discovery(p_double_feature boolean default null,p_hide_watched boolean default null)
returns jsonb language sql security invoker set search_path = '' as $$select matchapp_account.pro_discovery(p_double_feature,p_hide_watched)$$;
revoke all on function public.native_pro_discovery(boolean,boolean),matchapp_account.pro_discovery(boolean,boolean) from public,anon;
grant execute on function public.native_pro_discovery(boolean,boolean),matchapp_account.pro_discovery(boolean,boolean) to authenticated;