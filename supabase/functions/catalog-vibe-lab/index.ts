import { createRemoteJWKSet, jwtVerify } from "npm:jose@6.1.0";

const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
const repo = "jonasdesouzajr-maker/matchapp.tv";
const primary = "nvidia/nemotron-3.5-embed-1b";
const alternate = "nvidia/nemotron-3.5-embed-8b";
const local = "Local bilingual TF-IDF baseline (NVIDIA unavailable)";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {status, headers: {"content-type":"application/json", "cache-control":"no-store"}});

// Hand-authored notes about public works in channels/shelves.json. No user prompts or account data enter this lab.
const works = [
  {format:"screen", title:"The Playlist", note:"A startup team builds a music streaming service while engineers, artists and labels disagree about its future.",
   ptNote:"Uma equipe de uma startup desenvolve uma nova tecnologia de streaming de música enquanto engenheiros, artistas e gravadoras discordam sobre o futuro do serviço."},
  {format:"screen", title:"Girls from Ipanema / Coisa Mais Linda", note:"A woman sets out to open a music club in Rio de Janeiro as bossa nova takes shape.",
   ptNote:"Uma mulher decide abrir um clube de música no Rio de Janeiro no início da bossa nova."},
  {format:"screen", title:"The Sea Beast", note:"An ocean adventure where a young stowaway questions what monster hunters believe.",
   ptNote:"Nesta aventura no oceano, uma jovem clandestina questiona as crenças dos caçadores de monstros."},
  {format:"album", title:"Computer World (Remastered)", note:"Kraftwerk turns electronic rhythms and synthetic voices into the sound of everyday computing.",
   ptNote:"O Kraftwerk usa ritmos eletrônicos e vozes sintéticas para transformar a música em sons das máquinas e dos computadores do dia a dia."},
  {format:"album", title:"Getz/Gilberto", note:"Brazilian bossa nova meets jazz. João Gilberto's quiet guitar and voice share space with Stan Getz's saxophone.",
   ptNote:"A bossa nova brasileira encontra o jazz. O canto suave e o violão de João Gilberto dividem espaço com o saxofone de Stan Getz."},
  {format:"reading", title:"The Soul of a New Machine", note:"Tracy Kidder follows engineers trying to build a computer together under deadline pressure. Available as an audiobook.",
   ptNote:"Tracy Kidder acompanha uma equipe de engenheiros construindo um computador com prazo apertado. Também disponível em audiolivro."},
  {format:"reading", title:"The Enchanted April", note:"Four women share an Italian holiday villa. An unfamiliar garden and a slower pace change how they see each other.",
   ptNote:"Quatro mulheres passam as férias em uma vila italiana. Um jardim desconhecido e um ritmo mais lento mudam a maneira como elas se veem."}
];
const briefs = [
  {en:"Take me inside a team building new technology, then give me music that sounds like machines.",
   pt:"Quero acompanhar uma equipe criando tecnologia e depois ouvir música que lembre o som de máquinas.",
   expected:{screen:"The Playlist", album:"Computer World (Remastered)", reading:"The Soul of a New Machine"}},
  {en:"Give me an evening in a Rio music club, then a record with Brazilian guitar and jazz saxophone.",
   pt:"Quero passar a noite em um clube de música no Rio e depois ouvir um disco com violão brasileiro e sax de jazz.",
   expected:{screen:"Girls from Ipanema / Coisa Mais Linda", album:"Getz/Gilberto"}}
];
async function authorized(req: Request) {
  const bearer = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!bearer) return false;
  try {
    const {payload:p} = await jwtVerify(bearer, keys, {issuer, audience:"matchapp-catalog-vibe-lab", algorithms:["RS256"]});
    const ref = String(p.ref);
    const allowed = (ref === "refs/heads/labs/catalog-vibe" && p.event_name === "push") ||
      (ref === "refs/heads/main" && p.event_name === "workflow_dispatch");
    return allowed && p.repository_id === "1335327466" && p.repository === repo &&
      p.workflow_ref === repo + "/.github/workflows/catalog-vibe-lab.yml@" + ref;
  } catch { return false; }
}
// Only public text goes to the embedding service.
// One shared remote retry, including a switch between NVIDIA endpoints.
type Budget = { deadline: number; retried: boolean };
const pause = () => new Promise(resolve => setTimeout(resolve, 600));

async function rejection(response: Response): Promise<string> {
  // Never forward an upstream message. Classify only known, actionable hints.
  if (response.status === 410) {
    await response.body?.cancel().catch(() => {});
    return "model retired";
  }
  const detail = (await response.text().catch(() => "")).slice(0, 4096);
  if (/DEGRADED function cannot be invoked/i.test(detail)) return "service degraded";
  if (/batch size|too many inputs|maximum items/i.test(detail)) return "batch limit";
  if (/input_type/i.test(detail)) return "input type";
  if (/model not found|unknown model|function (?:id )?not found|no active (?:version|function)/i.test(detail)) return "model routing";
  if (/quota|credits exhausted|rate limit/i.test(detail)) return "provider limit";
  return "request rejected";
}

async function requestVectors(apiKey: string, model: string, input: string[], type: "passage" | "query", budget: Budget) {
  const body = JSON.stringify({model, input, input_type:type});
  for (;;) {
    const remaining = budget.deadline - Date.now();
    if (remaining <= 0) throw Error("Provider timeout");
    const signal = AbortSignal.timeout(Math.min(18000, remaining));
    let response: Response;
    try {
      response = await fetch("https://integrate.api.nvidia.com/v1/embeddings", {
        method:"POST", redirect:"error", signal,
        headers:{authorization:"Bearer " + apiKey, "content-type":"application/json", accept:"application/json"},
        body
      });
    } catch {
      if (signal.aborted) throw Error("Provider timeout");
      throw Error("Provider unavailable");
    }
    if (response.ok) {
      try { return await response.json(); }
      catch { throw Error(signal.aborted ? "Provider timeout" : "Invalid provider JSON"); }
    }
    if ([502,503,504].includes(response.status) && !response.headers.has("retry-after") &&
        !budget.retried && budget.deadline - Date.now() > 6000) {
      budget.retried = true;
      await response.body?.cancel().catch(() => {});
      await pause();
      continue;
    }
    throw Error("NVIDIA HTTP " + response.status + " (" + await rejection(response) + ")");
  }
}

type EmbeddingRow = {index:number; embedding:number[]};

function vectorsFor(input: string[], data: EmbeddingRow[]): number[][] {
  if(!Array.isArray(data) || data.length !== input.length) throw Error("Incomplete embeddings");
  const vectors = Array.from({length:input.length},(_,index)=>{
    const row=data.find(item=>item?.index===index);
    if(!Array.isArray(row?.embedding)||!row.embedding.length||!row.embedding.every(Number.isFinite))throw Error("Invalid embedding");
    const norm=Math.hypot(...row.embedding);
    if(!Number.isFinite(norm)||!norm)throw Error("Invalid norm");
    return row.embedding.map((n:number)=>n/norm);
  });
  if(vectors.some(v=>v.length!==vectors[0].length))throw Error("Inconsistent dimensions");
  return vectors;
}
function availabilityError(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  return ["NVIDIA HTTP 400 (service degraded)", "NVIDIA HTTP 410 (model retired)", "Provider timeout"].includes(error.message)
    ? error.message : null;
}

// CPU-bounded local comparison. Only published notes define the vocabulary and
// document frequencies. Neither the queries nor the expected titles train this index.
function localIndex(documents: string[], questions: string[]) {
  function terms(text: string) {
    const words = text.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().match(/[a-z0-9]{4,}/g) ?? [];
    const features = new Set<string>();
    for (const word of words) {
      features.add(word);
      // Prefixes cover common variations such as 'build', 'builds' and 'building'.
      if (word.length >= 5) features.add(word.slice(0,5) + "*");
    }
    return features;
  }
  const sets = documents.map(terms);
  const frequency = new Map<string,number>();
  for (const features of sets) {
    for (const term of features) frequency.set(term,(frequency.get(term) ?? 0)+1);
  }
  const weights = [...frequency].map(([term,count]) => ({
    term, idf:1+Math.log((documents.length+1)/(count+1))
  }));
  function vector(features: Set<string>) {
    return weights.map(({term,idf})=>features.has(term)?idf:0);
  }
  return {
    catalog:vectorsFor(documents,sets.map((set,index)=>({index,embedding:vector(set)}))),
    queries:vectorsFor(questions,questions.map((q,index)=>({index,embedding:vector(terms(q))})))
  };
}

Deno.serve(async (req:Request)=>{
  if(req.method!=="POST")return json({error:"POST required"},405);
  if(!await authorized(req))return json({error:"Private evaluation"},403);
  const key=Deno.env.get("NVIDIA_API_KEY");
  if(!key)return json({error:"NVIDIA_API_KEY unavailable"},503);
  const budget = {deadline:Date.now()+73000, retried:false};
  let stage = "passage";
  let model = primary;
  const outages: string[] = [];
  try {
    const passages = works.map(w=>w.title+". "+w.note);
    const questions = briefs.flatMap(b=>[b.en,b.pt]);
    let catalog: number[][], queries: number[][];
    let portuguese: ReturnType<typeof localIndex> | undefined;
    for (;;) {
      try {
        stage = "passage";
        catalog = vectorsFor(passages,(await requestVectors(key,model,passages,"passage",budget))?.data);
        stage = "query";
        queries = vectorsFor(questions,(await requestVectors(key,model,questions,"query",budget))?.data);
        break;
      } catch (error) {
        const reason = availabilityError(error);
        if (!reason) throw error;
        outages.push(model + " " + stage + ": " + reason);
        console.warn(outages[outages.length-1]);
        // A switch to the second endpoint consumes the single shared remote retry.
        if (stage === "passage" && model === primary && !budget.retried) {
          budget.retried = true;
          model = alternate;
          continue;
        }
        stage = "local";
        model = local;
        const english = localIndex(passages,briefs.map(b=>b.en));
        portuguese = localIndex(works.map(w=>w.title+". "+w.ptNote),briefs.map(b=>b.pt));
        catalog = english.catalog;
        queries = english.queries;
        break;
      }
    }
    stage = "ranking";
    if(catalog[0].length!==queries[0].length)throw Error("Inconsistent dimensions");
    const results=briefs.map((b,i)=>Object.entries(b.expected).map(([format,expected])=>{
      const ranked=[0,1].map(lang=>{
        const localized = lang === 1 ? portuguese : undefined;
        const v = localized ? localized.queries[i] : queries[portuguese ? i : 2*i+lang];
        const documents = localized ? localized.catalog : catalog;
        const scores = works.flatMap((w,k)=>w.format===format ? [{title:w.title,score:documents[k].reduce((sum,x,d)=>sum+x*v[d],0)}] : [])
          .sort((a,b)=>b.score-a.score);
        if (model === local && (scores[0].score <= 0 || scores[0].score === scores[1]?.score)) {
          throw Error("No unique local match");
        }
        return scores[0].title;
      });
      return {format,expected,en:ranked[0],ptBR:ranked[1],agree:ranked[0]===ranked[1],bothExpected:ranked.every(t=>t===expected)};
    }));
    if (model === local && !results.every(group=>group.every(row=>row.bothExpected))) {
      throw Error("Local comparison missed target");
    }
    return json({model,localizedNotes:!!portuguese,outages,retried:budget.retried,works:works.length,briefs:briefs.map((b,i)=>({en:b.en,ptBR:b.pt,results:results[i]}))});
  } catch(error) {
    // Only controlled diagnostics can leave the function; never log headers, vectors or upstream bodies.
    const msg = error instanceof Error ? error.message : "";
    const reason = /^(NVIDIA HTTP \d{3} \((batch limit|input type|model routing|model retired|service degraded|provider limit|request rejected)\)|Provider timeout|Invalid provider JSON|Invalid embedding|Invalid norm|No unique local match|Local comparison missed target|Incomplete embeddings|Inconsistent dimensions)$/.test(msg) ? msg : "Provider unavailable";
    const diagnostic = [...outages, stage + ": " + reason + (budget.retried ? " (retry used)" : "")].join(" / ");
    console.warn(diagnostic);
    return json({error:diagnostic},502);
  }
});
