const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const sql=require('node:fs').readFileSync('supabase/migrations/20270102082400_match_phone_link_number_formats.sql','utf8');

test('a second account cannot claim a saved or pending phone with or without a plus',async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create schema auth; create schema matchapp_rpc_private;
    create table auth.users(id int,phone text,phone_change text);
    create function auth.uid() returns int language sql as $$select nullif(current_setting('app.test_uid',true),'')::int$$;
    create function matchapp_rpc_private.can_link_phone_for_profile(candidate_phone text) returns boolean language sql as $$select false$$;
    revoke all on function matchapp_rpc_private.can_link_phone_for_profile(text) from public;
    insert into auth.users values(1,'12345678901',null),(2,'+12345678902','12345678903'),(3,'12345678904','+12345678905');`);
  await db.exec(sql);
  const allowed=async value=>(await db.query('select matchapp_rpc_private.can_link_phone_for_profile($1) as ok',[value])).rows[0].ok;
  assert.equal(await allowed('+12345678900'),false);
  await db.exec("set app.test_uid='1'");
  for(const v of [null,'','12345678900','+12345678902','+12345678903','+12345678904','+12345678905'])assert.equal(await allowed(v),false);
  for(const v of ['+12345678901','+12345678900'])assert.equal(await allowed(v),true);
 } finally {await db.close()}
});
