'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {parse} = require('parse5');
const {createHash} = require('node:crypto');
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0,16);

function readOptional(file) {
  try { return fs.readFileSync(file); }
  catch (err) { if (err.code!=='ENOENT') throw err; }
}

// Use parser offsets to retain original markup, escaping and query parameters.
// Never edit script bodies, comments, template text, inline code or external URLs.
function versionPage(root,source,hashes) {
  const edits=[];
  function visit(node) {
    const key=node.tagName==='script'?'src':node.tagName==='link'?'href':null;
    const loc=key && node.sourceCodeLocation?.attrs?.[key];
    if(loc){
      const raw=source.slice(loc.startOffset,loc.endOffset);
      const match=/^(?:src|href)\s*=\s*(["'])(\/[\w./-]+\.(?:js|css))(\?[^"'#]*)?\1$/i.exec(raw);
      if(match) {
        const [,quote,url,query='']=match;
        if(!url.startsWith('//') && !url.includes('..') && !/(?:adsense|adsterra|monetization|advertising|ads\.|consent)/i.test(url)){
          if(!hashes.has(url)){
            const bytes=readOptional(path.join(root,url));
            hashes.set(url,bytes?digest(bytes):null);
          }
          if(hashes.get(url)){
            const prefix=query.replace(/(?:&amp;|&|\?)maRev=[a-f0-9]+$/,'');
            const text=raw.slice(0,-1-query.length)+prefix+(prefix?'&amp;':'?')+'maRev='+hashes.get(url)+quote;
            edits.push({...loc,text});
          }
        }
      }
    }
    for(const child of node.childNodes||[])visit(child);
  }
  visit(parse(source,{sourceCodeLocationInfo:true}));
  edits.sort((a,b)=>a.startOffset-b.startOffset);
  let position=0,markup='';
  for(const edit of edits) {
    markup+=source.slice(position,edit.startOffset)+edit.text;
    position=edit.endOffset;
  }
  return markup+source.slice(position);
}

function stampLaunchAssets(root) {
  const versions = {};
  const hashes = new Map();
  for (const [mode,file] of [['home','index.html'],['kids','kids/index.html']]) {
    const target=path.join(root,file);
    const source=readOptional(target)?.toString('utf8');
    if(!source?.includes('src="/launch-sync.js?')) continue;
    const markup=versionPage(root,source,hashes);
    versions[mode]=digest(markup);
    fs.writeFileSync(target,markup.replace('<head>', '<head>\n<meta name="matchapp-launch" content="'+versions[mode]+'">'));
  }
  if(Object.keys(versions).length) fs.writeFileSync(path.join(root,'launch-version.json'),JSON.stringify(versions));
}
module.exports={stampLaunchAssets};
