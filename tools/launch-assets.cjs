'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0,16);

// Version same-origin resources in the staged HTML. Ordinary HTTPS navigation
// still owns code delivery. No runtime URL list, script installation or SW interception.
function stampLaunchAssets(root) {
  const versions = {};
  const hashes = new Map();
  for (const [mode,file] of [['home','index.html'],['kids','kids/index.html']]) {
    const target = path.join(root,file);
    if (!fs.existsSync(target)) continue;
    const source = fs.readFileSync(target,'utf8');
    if (!source.includes('src="/launch-sync.js?')) continue;
    const markup = source.replace(/<!--[^]*?-->|<script\b[^>]*>[^]*?<\/script\s*>|<link\b[^>]*>/gi, tag => {
      if (tag.startsWith('<!--')) return tag;
      const end = tag.indexOf('>');
      const opening = tag.slice(0,end);
      return opening.replace(/(\s(?:href|src)=)(["'])(\/[\w./-]+\.(?:js|css))(\?[^"'#]*)?\2/i,
        (whole,attr,q,url,query='')=>{
          if (url.startsWith('//') || url.includes('..') || /(?:adsense|adsterra|monetization|advertising|ads\.|consent)/i.test(url)) return whole;
          const asset = path.join(root,url);
          if(!fs.existsSync(asset) || !fs.statSync(asset).isFile()) return whole;
          if(!hashes.has(url)) hashes.set(url,digest(fs.readFileSync(asset)));
          const prefix = query.replace(/(?:&amp;|&|\?)maRev=[a-f0-9]+$/,'');
          return attr+q+url+prefix+(prefix?'&amp;':'?')+'maRev='+hashes.get(url)+q;
        }) + tag.slice(end);
    });
    versions[mode] = digest(markup);
    fs.writeFileSync(target,markup.replace('<head>', '<head>\n<meta name="matchapp-launch" content="'+versions[mode]+'">'));
  }
  if(Object.keys(versions).length) fs.writeFileSync(path.join(root,'launch-version.json'),JSON.stringify(versions));
}
module.exports={stampLaunchAssets};
