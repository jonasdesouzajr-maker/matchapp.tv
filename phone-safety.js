// Use the same notice in sign-in and account linking. No tracking or phone data.
(function(){
  'use strict';
  const copy={
  "en": "Enter your code only in MatchApp. We’ll never ask you to share it or pay to verify your number. Ignore unexpected codes.",
  "pt": "Digite o código só no MatchApp. Nunca pediremos que você compartilhe o código ou pague para verificar seu número. Ignore códigos não solicitados.",
  "es": "Introduce el código solo en MatchApp. Nunca te pediremos que lo compartas ni que pagues por verificar tu número. Ignora los códigos que no hayas solicitado.",
  "fr": "Saisissez le code uniquement dans MatchApp. Nous ne vous demanderons jamais de le partager ni de payer pour vérifier votre numéro. Ignorez les codes non sollicités.",
  "de": "Gib den Code nur in MatchApp ein. Wir bitten dich nie, ihn weiterzugeben oder für die Bestätigung deiner Nummer zu bezahlen. Ignoriere unangeforderte Codes.",
  "it": "Inserisci il codice solo in MatchApp. Non ti chiederemo mai di condividerlo o di pagare per verificare il numero. Ignora i codici non richiesti.",
  "tr": "Kodu yalnızca MatchApp’te girin. Kodu paylaşmanızı veya numaranızı doğrulamak için ödeme yapmanızı asla istemeyiz. İstemediğiniz kodları dikkate almayın.",
  "ru": "Вводите код только в MatchApp. Мы никогда не просим сообщить код или заплатить за подтверждение номера. Если вы не запрашивали код, проигнорируйте его.",
  "ar": "أدخل الرمز في MatchApp فقط. لن نطلب منك مشاركة الرمز أو دفع أي مبلغ لتأكيد رقمك. تجاهل أي رمز لم تطلبه.",
  "hi": "कोड केवल MatchApp में डालें। हम आपसे कभी भी कोड साझा करने या नंबर सत्यापित करने के लिए पैसे देने को नहीं कहेंगे। अगर आपने कोड नहीं माँगा है, तो उसे अनदेखा करें।",
  "id": "Masukkan kode hanya di MatchApp. Kami tidak akan meminta Anda membagikan kode atau membayar untuk memverifikasi nomor. Abaikan kode yang tidak Anda minta.",
  "ja": "コードはMatchAppでのみ入力してください。コードの共有や電話番号の確認に料金を求めることはありません。心当たりのないコードは無視してください。",
  "ko": "코드는 MatchApp에서만 입력하세요. 번호 인증을 위해 코드를 알려 달라거나 결제를 요구하지 않습니다. 요청하지 않은 코드는 무시하세요.",
  "zh": "仅在 MatchApp 中输入验证码。我们绝不会要求您透露验证码或付费验证手机号。请忽略未经您请求的验证码。",
  "zh-tw": "請只在 MatchApp 中輸入驗證碼。我們絕不會要求您透露驗證碼或付費驗證手機號碼。若您沒有要求驗證碼，請忽略該訊息。"
};
  function render(){
    const tag=String(window.MATCH_LANG||document.documentElement.lang||'en').toLowerCase().replace(/_/g,'-');
    const key=/^zh-(?:tw|hant|hk|mo)\b/.test(tag)?'zh-tw':tag.split('-')[0];
    const text=copy[key]||copy.en;
    document.querySelectorAll('[data-phone-safety]').forEach(node=>{node.textContent=text;});
  }
  for(const event of ['matchapp:langchange','matchapp:languagechange','DOMContentLoaded'])document.addEventListener(event,render);
  render();
})();
