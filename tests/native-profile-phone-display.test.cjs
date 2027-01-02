const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const read=p=>fs.readFileSync(p,'utf8');
const migration=read('supabase/migrations/20270102095154_native_profile_verified_phone_display.sql');
const baseline=read('supabase/migrations/20261202112901_native_profile_avatar_and_preferred_name.sql');
const start='CREATE OR REPLACE FUNCTION matchapp_account.read_profile()';
const before=baseline.slice(baseline.indexOf(start),baseline.indexOf('create function matchapp_account.save_identity')).trim();

test('downloaded profile formats a verified Auth fallback and preserves ownership and contact precedence',async()=>{
 const db=new PGlite();
 try{
  const original="coalesce(a.contact_phone,nullif(u.phone,''))";
  const formatted=`coalesce(a.contact_phone,case
            when u.phone_confirmed_at is not null and u.phone ~ '^[1-9][0-9]{7,14}$'
                then '+' || u.phone
            else nullif(u.phone,'') end)`;
  assert.equal(migration.slice(migration.indexOf(start)).trim(),before.replace(original,()=>formatted));
  await db.exec(`create schema auth;create schema matchapp_account;create schema matchapp_private;
    create table auth.users(id uuid primary key,phone text,phone_confirmed_at timestamptz,email text,raw_user_meta_data jsonb,is_anonymous boolean);
    create table public.profiles(id uuid,full_name text,nickname text,country text,dob date,profile_locked boolean);
    create table matchapp_account.preferences(user_id uuid,residence text,contact_phone text,avatar text,genres text[]);
    create table matchapp_account.identity_portraits(user_id uuid,avatar text);
    create table matchapp_private.pro_entitlements(user_id uuid,product_id text,provider text,status text,expires_at timestamptz,auto_renew boolean,cancel_at_period_end boolean,paid boolean,verified_at timestamptz,product_verified boolean);
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.subject',true),'')::uuid$$;
    create function matchapp_account.birth_date(date) returns date language sql as $$select $1$$;
    create function matchapp_private.pro_state(uuid) returns boolean language sql as $$select false$$;
    create function public.owns_play_lifetime_adfree(uuid) returns boolean language sql as $$select false$$;
    ${before}
    revoke execute on function matchapp_account.read_profile() from public;
    insert into auth.users(id,phone,phone_confirmed_at) values ('00000000-0000-0000-0000-000000000001','12025550123',now());
    set app.subject='00000000-0000-0000-0000-000000000001';`);
  const profile=async()=> (await db.query('select matchapp_account.read_profile() as data')).rows[0].data;
  const old=await profile();
  await db.exec(migration);
  assert.deepEqual(await profile(),{...old,phone:'+12025550123'});
  assert.equal((await db.query("select proacl::text as acl from pg_proc where oid='matchapp_account.read_profile()'::regprocedure")).rows[0].acl.match(/[{,]=X/) !== null,false);
  await db.exec("update auth.users set phone='+12025550123'");
  assert.equal((await profile()).phone,'+12025550123');
  await db.exec("update auth.users set phone='12025550123',phone_confirmed_at=null");
  assert.equal((await profile()).phone,'12025550123');
  await db.exec("update auth.users set phone='',phone_confirmed_at=null");
  assert.equal((await profile()).phone,null);
  await db.exec("update auth.users set phone='12025550123',phone_confirmed_at=now(); insert into matchapp_account.preferences(user_id,contact_phone) select id,'+12025550124' from auth.users");
  assert.equal((await profile()).phone,'+12025550124');
  await db.exec("update auth.users set is_anonymous=true");
  assert.equal(await profile(),null);
  await db.exec("update auth.users set is_anonymous=false; set app.subject='00000000-0000-0000-0000-000000000002'");
  assert.equal(await profile(),null);
 }finally{await db.close()}
});
