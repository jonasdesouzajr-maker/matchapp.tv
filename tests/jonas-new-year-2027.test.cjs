'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
const ownerRpcs = require('./fixtures/owner-read-rpc-before.json');
const read = name => readFileSync(name, 'utf8');
const migrations = 'supabase/migrations/';
const giftFiles = readdirSync(migrations).filter(name => name.endsWith('_jonas_new_year_2027_receipts.sql'));
assert.equal(giftFiles.length, 1);
const install = read(migrations + giftFiles[0]);
const rollout = read('supabase/operations/rollout_jonas_new_year_2027.sql');
const rehearsal = rollout.replace(/commit;\s*$/i, 'rollback;');
assert.notEqual(rehearsal, rollout);

test('Jonas New Year gift is isolated, additive, private and limited to one rollout', async () => {
  const db = new PGlite();
  const value = async sql => (await db.query(sql)).rows[0].v;
  const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
  const signIn = async (n, guest = false) => {
    await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('test.guest',$2,false)",
      [id(n), String(guest)]);
  };
  const receipt = () => value('select public.jonas_new_year_2027_received() v');
  const balances = () => value('select array_agg(credits order by id) v from public.profiles');
  const receipts = () => value('select count(*)::int v from matchapp_rpc_private.jonas_new_year_2027_receipts');
  const notices = () => value("select count(*)::int v from match_private.user_notifications where dedupe_key='jonas_new_year_2027'");
  const deliveries = () => value("select public.notification_server_batch(100)->'deliveries' v");
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create schema match_private; create schema matchapp_rpc_private;
      revoke all on schema matchapp_rpc_private from public,anon,authenticated,service_role;
      grant usage on schema public,auth to anon,authenticated,service_role;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select jsonb_build_object('is_anonymous',current_setting('test.guest',true)) $$;
      create table auth.users(id uuid primary key, created_at timestamptz default now(), email text,
        is_anonymous boolean default false, deleted_at timestamptz, banned_until timestamptz,
        email_confirmed_at timestamptz, phone_confirmed_at timestamptz);
      create table public.profiles(id uuid primary key references auth.users(id) on delete cascade,
        credits integer not null default 0 check(credits >= 0), purchased_matches int default 7,
        kids_credits int default 11, kids_purchased_matches int default 13, is_vip boolean default false,
        is_business boolean default false, daily_match_count int default 0, daily_match_date date default current_date);
      create table public.account_deletion_requests(user_id uuid primary key, purged_at timestamptz);
      create table public.credit_ledger(id bigint generated always as identity primary key,
        user_id uuid references auth.users(id) on delete cascade, delta integer not null, balance integer not null,
        reason text not null, pack text, stripe_event_id text);
      create table public.match_pack_ledger(id bigint generated always as identity primary key,
        user_id uuid, delta integer, balance integer, pack text, stripe_event_id text);
      create table match_private.billing_receipts(session_id text, user_id uuid, plan text);
      create function public.profile_is_complete(public.profiles) returns boolean language sql as $$select false$$;
      create function public.match_daily_limit_v2(boolean,boolean,boolean) returns int language sql as $$select 3$$;
    `);
    // Exercise the repo's actual eligibility, paid-only Family balance, Ask and registration functions.
    await db.exec(read(migrations + '20261215152150_family_bridge.sql'));
    for (const name of ['consume_credit(text)', 'match_credits()']) {
      await db.exec(ownerRpcs.find(rpc => rpc.signature === name).definition);
    }
    await db.exec(read(migrations + '20260918183543_unify_commercial_entitlements.sql'));
    await db.exec(read(migrations + '20260926195912_registration_welcome_10_matches_10_ai_20260926.sql'));
    // Use the real inbox and delivery batch. Friend triggers and taste suggestions are unrelated.
    await db.exec(read(migrations + '20260918115638_unified_notifications_and_title_watches.sql')
      .split('create or replace function match_private.friend_request_notification()')[0]);
    await db.exec(read(migrations + '20260924184930_taste_dna_daily_suggestions.sql'));
    await db.exec('create or replace function match_private.generate_taste_suggestions_for(p_uid uuid) returns integer language sql as $$select 0$$');
    await db.exec(`
      insert into auth.users(id,email_confirmed_at) select
        ('00000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,now() from generate_series(1,9) n;
      update auth.users set email_confirmed_at=null,phone_confirmed_at=now() where id='${id(2)}';
      update auth.users set is_anonymous=true where id='${id(3)}';
      update auth.users set deleted_at=now() where id='${id(4)}';
      update auth.users set banned_until=now()+interval '1 day' where id='${id(5)}';
      update auth.users set email_confirmed_at=null where id='${id(6)}';
      insert into public.account_deletion_requests values ('${id(7)}',null);
      insert into public.profiles(id) select id from auth.users where id <> '${id(9)}';
      update public.profiles set credits=25,is_vip=true where id='${id(2)}';
      insert into public.credit_ledger(user_id,delta,balance,reason,pack,stripe_event_id)
        values ('${id(2)}',25,25,'purchase','credits_25','test_receipt');
      insert into match_private.billing_receipts values ('test_receipt','${id(2)}','credits_25');
      insert into match_private.notification_preferences(user_id,device,email) values ('${id(2)}',true,true);
      insert into match_private.user_notifications(user_id,kind,title) values ('${id(2)}','account','Unrelated');
    `);
    await signIn(8);
    assert.equal(await value("select (claim_registration_welcome_bonus()->>'granted')::boolean v"), true);
    const before = [0,25,0,0,0,0,0,10];
    await db.exec(install);
    assert.deepEqual(await balances(), before);
    assert.equal(await receipt(), false);
    await db.exec(rehearsal);
    assert.deepEqual(await balances(), before);
    assert.equal(await receipts(), 0);
    assert.equal(await notices(), 0);
    assert.equal(await value('select count(*)::int v from matchapp_rpc_private.jonas_new_year_2027_rollout'), 0);

    // If any ledger entry fails, no recipient or marker may be left partially applied.
    await db.exec('alter table public.credit_ledger add constraint reject_gift check(delta <> 30)');
    await assert.rejects(db.exec(rollout), /reject_gift/);
    await db.exec('rollback');
    assert.deepEqual(await balances(), before);
    assert.equal(await receipts(), 0);
    await db.exec('alter table public.credit_ledger drop constraint reject_gift');
    // A bell write failure must also roll back the ledger, receipts, and balances.
    await db.exec("alter table match_private.user_notifications add constraint reject_notice check(dedupe_key <> 'jonas_new_year_2027')");
    await assert.rejects(db.exec(rollout), /reject_notice/);
    await db.exec('rollback');
    assert.deepEqual(await balances(), before);
    assert.equal(await receipts(), 0);
    assert.equal(await notices(), 0);
    await db.exec('alter table match_private.user_notifications drop constraint reject_notice');
    await db.exec(rollout);
    assert.deepEqual(await balances(), [30,55,0,0,0,0,0,40]);
    assert.equal(await receipts(), 3);
    assert.equal(await notices(), 3);
    assert.equal(await value(`select count(*)::int v from match_private.user_notifications n
      join matchapp_rpc_private.jonas_new_year_2027_receipts r using(user_id)
      where n.dedupe_key='jonas_new_year_2027' and n.kind='account' and n.title='Happy 2027! 🎁'
      and n.body='We’ve added 30 free Ask Jonas credits to your account. Try a book recommendation or compare two products.'
      and n.href='' and n.payload='{"campaign":"jonas_new_year_2027","credits":30}'::jsonb and n.read_at is null`), 3);
    assert.deepEqual((await deliveries()).map(n => n.title), ['Unrelated']);
    const inbox = await value("select notifications_action('list') v");
    assert.equal(inbox.unread, 1);
    assert.equal(inbox.notifications[0].payload.campaign, 'jonas_new_year_2027');
    assert.equal(await value('select recipient_count::int v from matchapp_rpc_private.jonas_new_year_2027_rollout'), 3);
    assert.equal(await value(`select count(*)::int v from matchapp_rpc_private.jonas_new_year_2027_receipts r
      join public.credit_ledger l on l.id=r.ledger_id and r.user_id=l.user_id
      join public.profiles p on p.id=r.user_id where l.reason='jonas_new_year_2027'
      and l.delta=30 and l.balance=p.credits and l.stripe_event_id is null`), 3);
    assert.equal(await value(`select credits v from matchapp_family.paid('${id(1)}')`), 0);
    assert.equal(await value(`select credits v from matchapp_family.paid('${id(2)}')`), 25);
    assert.equal(await value(`select bool_and(kids_credits=11 and kids_purchased_matches=13
      and daily_match_count=0 and purchased_matches=case when id='${id(8)}' then 17 else 7 end) v from profiles`), true);
    assert.equal(await value("select (claim_registration_welcome_bonus()->>'granted')::boolean v"), false);

    for (const role of ['anon','service_role','authenticated']) {
      await db.exec('set role ' + role);
      await assert.rejects(db.query('select * from matchapp_rpc_private.jonas_new_year_2027_receipts'), /permission denied/);
      await assert.rejects(db.query('select matchapp_rpc_private.jonas_new_year_2027_received()'), /permission denied/);
      if (role !== 'authenticated') await assert.rejects(receipt(), /permission denied/);
      else {
        await signIn(1); assert.equal(await receipt(), true);
        await signIn(1,true); assert.equal(await receipt(), false);
        await signIn(3); assert.equal(await receipt(), false);
        await assert.rejects(db.query(`select public.jonas_new_year_2027_received('${id(1)}'::uuid)`), /does not exist/);
      }
      await db.exec('reset role');
    }

    await signIn(1);
    assert.equal(await value("select (match_credits()->>'credits')::int v"), 30);
    assert.equal(await value("select (consume_ai_action('ask_ai')->>'credits')::int v"), 30);
    await db.exec(`update profiles set daily_match_count=3 where id='${id(1)}'`);
    assert.equal(await value("select (consume_ai_action('ask_ai')->>'credits')::int v"), 29);
    await db.exec(`
      update auth.users set email_confirmed_at=now() where id='${id(6)}';
      insert into auth.users(id,phone_confirmed_at) values('${id(10)}',now());
      insert into profiles(id) values('${id(9)}'),('${id(10)}');
    `);
    await db.exec(rollout);
    assert.equal(await receipts(), 3);
    assert.equal(await notices(), 3);
    assert.deepEqual((await deliveries()).map(n => n.title), ['Unrelated']);
    assert.deepEqual(await balances(), [29,55,0,0,0,0,0,40,0,0]);
    assert.equal(await receipt(), true);
    await signIn(10); assert.equal(await receipt(), false);
  } finally {
    await db.close();
  }
});
