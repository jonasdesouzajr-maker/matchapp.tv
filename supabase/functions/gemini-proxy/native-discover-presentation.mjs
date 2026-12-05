import { adultLanguageTag } from "../_shared/adult-language.mjs";

// A compatibility hint for the installed Compose client's HttpsURLConnection.
// This is presentation only: user agents never establish identity or permission.
export function isNativeAndroidDiscover(req,body){
 return body?.mode==="discover"&&body?.kidsMode!==true&&
  /^Dalvik\/[^\s]+ \([^)\r\n]*\bAndroid\b[^)\r\n]*\)$/.test(req.headers.get("user-agent")||"");
}

// Exact tab labels from native version 216's Catalog/native-labels.json.
// Order: Home, Discover, Jonas, My List, Profile. No website-only tabs are implied.
export const NATIVE_TAB_LABELS=Object.freeze({
 en:["Home","Discover","Jonas","My List","Profile"],
 "pt-BR":["Início","Descobrir","Jonas","Minha lista","Perfil"],
 es:["Inicio","Descubrir","Jonas","Mi lista","Perfil"],
 fr:["Accueil","Découvrir","Jonas","Ma liste","Profil"],
 de:["Start","Entdecken","Jonas","Meine Liste","Profil"],
 it:["Home","Scopri","Jonas","La mia lista","Profilo"],
 tr:["Ana Sayfa","Keşfet","Jonas","Listem","Profil"],
 ru:["Главная","Обзор","Jonas","Мой список","Профиль"],
 ar:["الرئيسية","اكتشف","Jonas","قائمتي","الملف الشخصي"],
 hi:["होम","खोजें","Jonas","मेरी सूची","प्रोफ़ाइल"],
 id:["Beranda","Jelajahi","Jonas","Daftarku","Profil"],
 ja:["ホーム","見つける","Jonas","マイリスト","プロフィール"],
 ko:["홈","탐색","Jonas","내 목록","프로필"],
 zh:["首页","发现","Jonas","我的片单","个人资料"],
 "zh-TW":["首頁","探索","Jonas","我的片單","個人資料"]
});

// Exact version 216 action labels, including Catalog inline EN/PT overrides.
// Order: find match, ask AI, listen, watch later, history, watched, together, website.
export const NATIVE_ACTION_LABELS=Object.freeze({
 "en":["▶  Find my match","▶  Ask AI","Listen","Watch later","History","Watched","Match Together","Visit official website"],
 "pt-BR":["▶  Encontrar meu match","▶  Perguntar à IA","Ouvir","Assistir depois","Histórico","Já vi","Match Together","Visitar site oficial"],
 "es":["Encontrar mi match","▶ Preguntar a la IA","Leer respuesta en voz alta","Ver más tarde","Historial","Vistos","Match en pareja","Visita el sitio web oficial"],
 "fr":["Trouver mon match","▶ Demander à l'IA","Lire la réponse à voix haute","Regarder plus tard","Historique","Visionnés","Match à deux","Visiter le site officiel"],
 "de":["Mein Match finden","▶ KI fragen","Antwort vorlesen","Später ansehen","Verlauf","Angesehen","Gemeinsam matchen","Offizielle Website besuchen"],
 "it":["Trova il mio match","▶ Chiedi all'IA","Leggi la risposta ad alta voce","Guarda più tardi","Cronologia","Visti","Match in coppia","Visita il sito ufficiale"],
 "tr":["Eşleşmemi bul","▶ Yapay Zekaya Sor","Yanıtı sesli oku","Daha sonra izle","Geçmiş","İzlenenler","Birlikte eşleş","Resmi web sitesini ziyaret edin"],
 "ru":["Найти мой вариант","▶ Спросить ИИ","Прочитать ответ вслух","Смотреть позже","История","Просмотрено","Подбор вдвоём","Посетите официальный сайт"],
 "ar":["اعثر على اختياري","▶ اسأل الذكاء الاصطناعي","قراءة الرد بصوت عالٍ","المشاهدة لاحقًا","السجل","تمت المشاهدة","تطابق معًا","تفضل بزيارة الموقع الرسمي"],
 "hi":["मेरा मैच खोजें","▶ एआई से पूछें","जवाब ज़ोर से पढ़ें","बाद में देखें","इतिहास","देखे गए","साथ में मैच","आधिकारिक वेबसाइट पर जाएँ"],
 "id":["Temukan rekomendasi saya","▶ Tanya AI","Bacakan balasan","Tonton nanti","Riwayat","Ditonton","Match Bersama","Kunjungi situs web resmi"],
 "ja":["マッチを見つける","▶ AIに質問","返答を読み上げる","後で見る","履歴","視聴済み","一緒にマッチ","公式サイトをご覧ください"],
 "ko":["내 매치 찾기","▶ AI에게 질문하기","답변 소리 내어 읽기","나중에 보기","시청 기록","시청한 콘텐츠","함께 매치","공식 웹사이트 방문"],
 "zh":["找到我的推荐","▶ 询问 AI","朗读回复","稍后观看","历史记录","已观看","一起匹配","访问官方网站"],
 "zh-TW":["找到我的推薦","▶ 詢問 AI","朗讀回覆","稍後觀看","歷史記錄","已觀看","一起配對","訪問官方網站"]
});

export const NATIVE_ANDROID_PRESENTATION=" NATIVE ANDROID PRESENTATION: This reply is displayed as plain text in the native MatchApp Ai Android app. Use the native guide below, even if earlier replies described website navigation. Use the exact quoted UI labels for the currently selected language, even when earlier conversation turns used another language. Write plain text without Markdown or HTML, and never describe text links as tappable app controls. Preserve the selected language and exact source titles; when citing a website, keep its full supplied HTTPS address.";

export function nativeDiscoverGuide(language){
 const locale=adultLanguageTag(language);
 const labels=NATIVE_TAB_LABELS[locale]||NATIVE_TAB_LABELS.en;
 const [home,discover,jonas,list,profile]=labels.map(name=>JSON.stringify(name));
 const [findMatch,askAi,listen,watchLater,history,watched,together,website]=
  (NATIVE_ACTION_LABELS[locale]||NATIVE_ACTION_LABELS.en).map(name=>JSON.stringify(name));
 return "NATIVE ANDROID GUIDE: The bottom navigation contains exactly these five tabs, with the visible labels for the selected language: "+
  labels.map(name=>JSON.stringify(name)).join(", ")+". "+
  home+" lets the user choose a mood, formats/categories and regional streaming services, then choose "+findMatch+"; trending title cards open details. "+
  discover+" browses and searches the catalogue, has category filters, and its "+askAi+" action opens Jonas. "+
  jonas+" accepts typed or voice questions and shows replies and related title cards; "+listen+" reads an answer aloud. "+
  "Save a title from its card or details, then find it in "+list+". That tab contains "+watchLater+", "+history+" (opened titles) and "+watched+". "+
  profile+" contains the account, app language, country, plan, voice and other settings. "+
  "There is no native Explore tab or website menu. Books, Recipes, Guide and Events are website destinations, not native tabs. "+
  together+" and "+website+" in "+profile+" are real browser handoffs; describe that handoff only when relevant. "+
  "Give short, useful steps using the exact quoted localized tab and action labels. For initial help, explain choosing preferences and finding a match, searching, asking Jonas, saving titles, and changing language/country; do not add an unsolicited upsell. "+
  "Do not invent controls, availability, prices, entitlements or clickable links in this plain-text reply.\n\n";
}

const NATIVE_ROUTES=new Set(["/","/index.html","/discover.html","/jonas/","/jonas/index.html","/profile/","/profile/profile.html"]);
function escaped(text,index){
 let count=0;for(let i=index-1;i>=0&&text[i]==="\\";i--)count++;
 return count%2===1;
}
// Unwrap only complete inline links with a known destination shape. Balanced URL
// parentheses survive unchanged; malformed/escaped constructs and title punctuation
// are left intact. Other Markdown-like punctuation may be part of an exact title.
export function nativePlainAnswer(answer){
 if(typeof answer!=="string")return answer;
 let result="",cursor=0;
 for(let i=0;i<answer.length;i++){
  if(answer[i]!=="["||escaped(answer,i)||answer[i-1]==="!")continue;
  const labelEnd=answer.indexOf("](",i+1);
  if(labelEnd<0||labelEnd-i>1024)continue;
  const label=answer.slice(i+1,labelEnd);
  if(!label||/[\r\n]/.test(label))continue;
  let nesting=0,balanced=true;
  for(let j=0;j<label.length;j++){
   if(escaped(label,j))continue;
   if(label[j]==="[")nesting++;else if(label[j]==="]"&&--nesting<0){balanced=false;break;}
  }
  if(!balanced||nesting!==0)continue;
  let end=labelEnd+2,depth=1;
  for(;end<answer.length&&end-labelEnd<=4096;end++){
   const char=answer[end];
   if(char==="\\"||/[\r\n]/.test(char))break;
   if(char==="(")depth++;else if(char===")"&&--depth===0)break;
  }
  if(depth!==0)continue;
  const target=answer.slice(labelEnd+2,end);
  if(!target||/\s/.test(target)||!(/^(?:https?:\/\/|\/(?!\/))/.test(target)))continue;
  let replacement;
  if(NATIVE_ROUTES.has(target))replacement=label;
  else{
   const destination=target.startsWith("/")?"https://matchapp.tv"+target:target;
   replacement=label===destination?destination:label+" ("+destination+")";
  }
  result+=answer.slice(cursor,i)+replacement;cursor=end+1;i=end;
 }
 return result+answer.slice(cursor);
}

// Only answer prose changes. Recommendation records, provider metadata and
// status/headers retain their existing meaning; web, Kids and errors are no-ops.
export async function nativeDiscoverResponse(response,nativeAndroid){
 if(!nativeAndroid||!response.ok)return response;
 try{
  const data=await response.clone().json();let changed=false;
  for(const candidate of Array.isArray(data?.candidates)?data.candidates:[]){
   for(const part of Array.isArray(candidate?.content?.parts)?candidate.content.parts:[]){
    if(typeof part?.text!=="string")continue;
    let payload;try{payload=JSON.parse(part.text);}catch{continue;}
    if(!payload||typeof payload.answer!=="string")continue;
    const answer=nativePlainAnswer(payload.answer);
    if(answer===payload.answer)continue;
    part.text=JSON.stringify({...payload,answer});changed=true;
   }
  }
  if(!changed)return response;
  const headers=new Headers(response.headers);headers.delete("Content-Length");headers.delete("Content-Encoding");
  return new Response(JSON.stringify(data),{status:response.status,statusText:response.statusText,headers});
 }catch{return response;}
}
