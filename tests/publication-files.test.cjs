'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {readOptional,publish}=require('../tools/publication-files.cjs');

test('publisher distinguishes absent files, empty pages, invalid inputs and binary assets',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'matchapp-publish-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'index.html');
  assert.equal(readOptional(file),undefined);
  assert.throws(()=>readOptional(dir));
  publish(file,'');
  assert.equal(readOptional(file),'');
  const bytes=Buffer.from([0,255,128]);
  publish(file,bytes);
  assert.deepEqual(readOptional(file,null),bytes);
  assert.throws(()=>publish(file,{}),TypeError);
  assert.deepEqual(readOptional(file,null),bytes);
  assert.deepEqual(fs.readdirSync(dir),['index.html']);
});
