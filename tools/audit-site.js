// Read-only site audit: JavaScript, inline scripts, local links/assets and sitemap.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{parse:parseHTML}=require('parse5');
const root=path.join(__dirname,'..'); const issues=[], files=[];
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(['.git','node_modules'].includes(e.name))continue;const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else files.push(p);}}walk(root);
const fragments=new Map();const external=new Set();
// Audit one HTML tree at a time; retain only exact fragment strings, not browser Windows.
const attr=(el,name)=>el.attrs?.find(a=>a.name===name&&!a.prefix)?.value??null;
function* elements(node){if(node.tagName)yield node;for(const child of node.childNodes||[])yield* elements(child);}
const parse=p=>[...elements(parseHTML(fs.readFileSync(p,'utf8'),{scriptingEnabled:false}))];
const indexFragments=(p,els)=>{if(!fragments.has(p))fragments.set(p,new Set(els.flatMap(el=>[attr(el,'id'),attr(el,'name')]).filter(v=>v!==null)));return fragments.get(p);};
function hasFragment(p,id){return (fragments.get(p)||indexFragments(p,parse(p))).has(id);}
function text(node){return node.nodeName==='#text'?node.value:(node.childNodes||[]).map(text).join('');}
function localTarget(url){let p=path.join(root,decodeURIComponent(url.pathname));if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');return p;}
function runtimeFragment(target,id){const rel=path.relative(root,target).replaceAll('\\','/');return (rel==='index.html'&&id==='latest-news')||(rel==='kids/index.html'&&id==='kids-match-stage');}
for(const p of files){const rel=path.relative(root,p);if(/\.(js|cjs)$/.test(p)){try{new vm.Script(fs.readFileSync(p,'utf8'),{filename:rel});}catch(e){issues.push({file:rel,kind:'syntax',detail:e.message});}}
if(!p.endsWith('.html'))continue;const d=parse(p);indexFragments(p,d);const base='https://matchapp.tv/'+rel.replaceAll('\\','/');
for(const script of d.filter(el=>el.tagName==='script'&&attr(el,'src')===null)){const type=attr(script,'type'),content=text(script);if(type==='application/ld+json'){try{JSON.parse(content);}catch(e){issues.push({file:rel,kind:'structured-data',detail:e.message});}}else if(!type||type==='text/javascript'){try{new vm.Script(content);}catch(e){issues.push({file:rel,kind:'inline-syntax',detail:e.message});}}}
for(const el of d){const value=attr(el,'href')||attr(el,'src');if(!value||/^(mailto:|tel:|data:|javascript:|intent:|googlechrome:)/i.test(value))continue;let url;try{url=new URL(value,base);}catch(_){issues.push({file:rel,kind:'invalid-url',detail:value});continue;}
if(url.hostname!=='matchapp.tv'&&url.hostname!=='www.matchapp.tv'){if(url.protocol==='https:')external.add(url.href);continue;}
const target=localTarget(url);if(!fs.existsSync(target)){issues.push({file:rel,kind:'missing-local',detail:value});continue;}
if(url.hash&&target.endsWith('.html')){const id=decodeURIComponent(url.hash.slice(1));if(!hasFragment(target,id)&&!runtimeFragment(target,id))issues.push({file:rel,kind:'missing-fragment',detail:value});}}
const ids=new Set();for(const el of d){const id=attr(el,'id');if(id===null)continue;if(ids.has(id))issues.push({file:rel,kind:'duplicate-id',detail:id});ids.add(id);}
}
const sitemapDOM=new JSDOM(fs.readFileSync(path.join(root,'sitemap.xml'),'utf8'),{contentType:'text/xml'}),sitemap=sitemapDOM.window.document;
for(const loc of sitemap.querySelectorAll('loc')){if(!fs.existsSync(localTarget(new URL(loc.textContent))))issues.push({file:'sitemap.xml',kind:'missing-page',detail:loc.textContent});}
sitemapDOM.window.close();
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));for(const icon of manifest.icons)if(!fs.existsSync(localTarget(new URL(icon.src,'https://matchapp.tv'))))issues.push({file:'manifest.json',kind:'missing-icon',detail:icon.src});
const report={files:files.length,html:fragments.size,js:files.filter(p=>/\.(js|cjs)$/.test(p)).length,externalUrls:[...external],issues};
fs.writeFileSync(path.join(root,'audit-results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({...report,externalUrls:external.size},null,2));
if(issues.length)process.exitCode=1;
