const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
test('summaries remove markup and preserve word boundaries',()=>{
  const code=source.slice(source.indexOf('function stripTags('),source.indexOf('\n}',source.indexOf('function stripTags('))+2);
  const strip=vm.runInNewContext(code+'\nstripTags');
  assert.equal(strip('<p>One</p><p>Two</p>'),'One Two');
  assert.equal(strip(null),'');
  assert.equal(strip('<b>One</b> <broken'),'One broken');
});
test('support mail extracts readable text and decodes each entity exactly once',async()=>{
  const {parseFragment}=await import('parse5');
  const src=fs.readFileSync('supabase/functions/support-agent/index.ts','utf8');
  const code=src.slice(src.indexOf('function stripHtml'),src.indexOf('function extractEmail'))
    .replace('html:string','html').replace('parts:string[]','parts').replace('stack.pop()!','stack.pop()');
  const strip=vm.runInNewContext(code+'\nstripHtml',{parseFragment});
  assert.equal(strip('<style>ignored</style><p>One &amp; two</p><script>ignored</script><div>Three<br>Four</div>'),'One & two\nThree\nFour');
  assert.equal(strip('&amp;lt;'),'&lt;');
});
