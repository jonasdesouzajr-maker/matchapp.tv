const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=relative=>fs.readFileSync(path.join(root,relative),'utf8');
const links=require('../tools/prepare-android-app-links.cjs');
const EXAMPLE='AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';
test('assetlinks generator uses adult Play package and rejects incomplete certificates',()=>{
 assert.equal(links.PACKAGE,'com.jonas.papercup');
 assert.throws(()=>links.buildAssetLinks('REPLACE_WITH_PLAY_APP_SIGNING_SHA256'));
 assert.throws(()=>links.buildAssetLinks('66:EB:B2'));
 const doc=JSON.parse(links.buildAssetLinks(EXAMPLE));
 assert.equal(doc[0].target.package_name,links.PACKAGE);
 assert.deepEqual(doc[0].relation,['delegate_permission/common.handle_all_urls']);
 assert.equal(doc[0].target.sha256_cert_fingerprints[0],EXAMPLE);
});
test('adult Android currently routes canonical matching, pricing and profile links',()=>{
 const manifest=read('android-studio/app/src/main/AndroidManifest.xml');
 const activity=read('android-studio/app/src/main/java/com/jonas/papercup/MainActivity.kt');
 assert.match(manifest,/android:autoVerify="true"/);
 assert.match(manifest,/android:scheme="https" android:host="matchapp\.tv"/);
 assert.doesNotMatch(manifest,/www\.matchapp\.tv/);
 assert.match(activity,/return data\.buildUpon\(\)\.scheme\("https"\)\.build\(\)\.toString\(\)/);
 assert.match(activity,/isKidsUri\(data\)/);
});
test('successful server-verified profile registration queues GTM conversion with no user PII',()=>{
 const js=read('registration-upgrade.js');
 assert.match(js,/sb\.rpc\('complete_registration'/);
 assert.match(js,/if \(error \|\| !response\?\.profile_locked \|\| !response\?\.registration_completed\)/);
 assert.match(js,/existing\?\.profile_locked && existing\?\.registration_completed_at/);
 assert.match(js,/if \(saved\.full_name !== name/);
 assert.match(js,/event:'registration_completed'/);
 assert.ok(js.indexOf("event:'registration_completed'")>js.indexOf("if (saved.full_name !== name"),
   'Only emit conversion after verifying the server-backed identity');
 assert.doesNotMatch(js,/dataLayer\.push\(\{event:'registration_completed'[^\n]*(?:email|user_id|name):/);
});
test('Stripe conversion is emitted only after backend confirms delivered and deduplicated per session',()=>{
 const js=read('purchase.js');
 assert.match(js,/if\(!error&&data\?\.delivered===true\)\{const plan=/);
 assert.match(js,/recordVerifiedPurchase\(sessionId,plan,data\)/);
 assert.match(js,/sessionStorage\.getItem\(key\)==='1'/);
 assert.match(js,/event:'purchase_verified'/);
 assert.doesNotMatch(js,/payload\.value=/);
});
test('production assetlinks is either pending verified fingerprint or matches adult app',t=>{
 const doc=JSON.parse(read('.well-known/assetlinks.json'));
 if(doc?.[0]?.target?.sha256_cert_fingerprints?.[0]==='REPLACE_WITH_PLAY_APP_SIGNING_SHA256'){
  t.diagnostic('PENDING: real Play app-signing SHA-256 has not been provided; production deep-link verification is NOT complete.');
  t.skip('Production assetlinks is an unfinished template; do not treat this as verified.');
  return;
 }
 // The currently hosted file targets a retired package. Fail until fixed.
 assert.equal(doc[0].target.package_name,links.PACKAGE,'Fix stale app package in production assetlinks.json');
 links.normalizeFingerprint(doc[0].target.sha256_cert_fingerprints[0]);
});

test('Kids and adult Play signing certificates are preserved in both association documents',()=>{
 const doc=JSON.parse(read('.well-known/assetlinks.json'));
 assert.deepEqual(doc,JSON.parse(read('android-studio/play/assetlinks.json')));
 const adult=doc.find(x=>x.target.package_name===links.PACKAGE);
 const kids=doc.find(x=>x.target.package_name==='tv.matchapp.kids');
 assert.deepEqual(adult.target.sha256_cert_fingerprints,["66:EB:B2:FF:31:C6:57:42:FB:D9:9E:0D:89:0A:B2:F1:56:E4:DA:5C:19:1A:AF:67:5A:DA:4E:D5:FF:EE:74:B8","12:E6:EE:F1:E7:B6:3D:04:96:3B:FD:A7:8B:55:8D:CE:CD:93:10:72:38:6C:9E:92:70:EE:AC:5E:90:53:87:80"]);
 assert.deepEqual(kids.target.sha256_cert_fingerprints,["E7:70:E1:A8:2C:40:FC:B6:B8:71:6D:64:51:C4:F2:ED:81:82:66:8F:30:C5:84:8D:44:4B:5E:5E:BC:DE:DE:67","AD:1D:2F:35:10:9B:91:5F:E8:DA:3B:AF:96:D2:48:F1:7C:DF:96:10:FA:7C:E2:54:4D:2B:EC:32:EF:3D:98:82","81:3B:56:B3:8E:05:1A:83:75:04:55:D2:65:08:CA:5E:D5:FD:8D:44:69:80:85:EC:9E:BD:8D:B9:BC:04:23:7B"]);
 assert.deepEqual(kids.relation,['delegate_permission/common.handle_all_urls']);
 const merged=JSON.parse(links.mergeAssetLinks(doc,EXAMPLE));
 assert.deepEqual(merged.find(x=>x.target.package_name==='tv.matchapp.kids'),kids);
 assert.deepEqual(merged.find(x=>x.target.package_name===links.PACKAGE).target.sha256_cert_fingerprints,[...adult.target.sha256_cert_fingerprints,EXAMPLE]);
});
