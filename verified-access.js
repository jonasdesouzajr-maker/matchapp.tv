// A verified phone is another identifier for the same account. Passwords never go into profile data.
(() => {
  'use strict';
  const fields = 'login|sms|country|number|password|shared|change|again|failed|invalid|saved|retry'.split('|');
  const strings = {
    en:'Sign in with phone and password|Use an SMS code|Country|Mobile number|Password|Your verified number works with your account password. Setting a new password here also changes email sign-in. Remove your number before giving it up.|Set or replace account password|Repeat password|Could not sign in. Check the number and password or use an SMS code.|Enter the same password twice, at least 12 characters.|Password saved. You can now sign in with your verified number.|Could not confirm the change. Sign in again and retry.',
    pt:'Entrar com telefone e senha|Usar código por SMS|País|Celular|Senha|Use o número verificado com a senha da conta. A nova senha também altera o acesso por e-mail. Desvincule o número antes de deixar de usá-lo.|Definir ou trocar a senha da conta|Repita a senha|Não foi possível entrar. Confira o número e a senha ou use um código por SMS.|Digite a mesma senha duas vezes, com pelo menos 12 caracteres.|Senha salva. Entre com seu número verificado e a senha.|Não foi possível confirmar a alteração. Entre de novo e tente novamente.',
    es:'Entrar con teléfono y contraseña|Usar código SMS|País|Móvil|Contraseña|Usa tu número verificado con la contraseña de la cuenta. Cambiarla también afecta al acceso por correo. Desvincula el número antes de dejar de usarlo.|Crear o cambiar contraseña de la cuenta|Repite la contraseña|Revisa el número y la contraseña o usa un código SMS.|Repite la misma contraseña de al menos 12 caracteres.|Contraseña guardada. Ya puedes usar tu número verificado.|No se confirmó el cambio. Vuelve a iniciar sesión.',
    fr:'Connexion par téléphone et mot de passe|Utiliser un code SMS|Pays|Portable|Mot de passe|Votre numéro vérifié et votre e-mail utilisent le même mot de passe. Le modifier ici change les deux accès.|Définir ou remplacer le mot de passe|Confirmer le mot de passe|Vérifiez le numéro et le mot de passe ou utilisez un SMS.|Saisissez deux fois le même mot de passe de 12 caractères minimum.|Mot de passe enregistré.|Modification non confirmée. Reconnectez-vous.',
    de:'Mit Telefon und Passwort anmelden|SMS-Code verwenden|Land|Mobilnummer|Passwort|Für bestätigte Nummer und E-Mail gilt dasselbe Passwort. Änderungen gelten für beide.|Kontopasswort festlegen oder ändern|Passwort wiederholen|Nummer und Passwort prüfen oder SMS verwenden.|Dasselbe Passwort zweimal eingeben, mindestens 12 Zeichen.|Passwort gespeichert.|Änderung nicht bestätigt. Erneut anmelden.',
    it:'Accedi con telefono e password|Usa codice SMS|Paese|Cellulare|Password|La password è comune al numero verificato e alla mail. Cambia per entrambi.|Imposta o cambia password|Ripeti password|Controlla numero e password o usa SMS.|Ripeti la stessa password di almeno 12 caratteri.|Password salvata.|Modifica non confermata. Accedi di nuovo.',
    tr:'Telefon ve parolayla gir|SMS kodu kullan|Ülke|Cep telefonu|Parola|Doğrulanmış numara ve e-posta aynı parolayı kullanır. Değişiklik ikisini de etkiler.|Hesap parolası belirle veya değiştir|Parolayı tekrarla|Numarayı ve parolayı kontrol et veya SMS kullan.|Aynı parolayı iki kez gir, en az 12 karakter.|Parola kaydedildi.|Değişiklik doğrulanamadı. Yeniden giriş yap.',
    ru:'Войти по телефону и паролю|Код из СМС|Страна|Телефон|Пароль|Подтверждённый номер и почта используют общий пароль. Изменение касается обоих способов входа.|Создать или изменить пароль|Повторите пароль|Проверьте номер и пароль или используйте СМС.|Введите один пароль дважды, минимум 12 символов.|Пароль сохранён.|Изменение не подтверждено. Войдите снова.',
    ar:'الدخول بالهاتف وكلمة المرور|استخدام رمز SMS|الدولة|رقم الهاتف|كلمة المرور|كلمة المرور واحدة للرقم المؤكد والبريد الإلكتروني. التغيير يشمل كليهما.|تعيين أو تغيير كلمة مرور الحساب|أعد كلمة المرور|تحقق من الرقم وكلمة المرور أو استخدم رمز SMS.|أدخل كلمة المرور نفسها مرتين، 12 حرفًا على الأقل.|تم حفظ كلمة المرور.|تعذر تأكيد التغيير. سجل الدخول مجددًا.',
    hi:'फ़ोन और पासवर्ड से लॉग इन करें|SMS कोड इस्तेमाल करें|देश|मोबाइल नंबर|पासवर्ड|सत्यापित नंबर और ईमेल का पासवर्ड एक है। बदलाव दोनों पर लागू होगा।|पासवर्ड बनाएं या बदलें|पासवर्ड दोहराएं|नंबर और पासवर्ड जाँचें या SMS इस्तेमाल करें।|कम से कम 12 अक्षरों का एक ही पासवर्ड दो बार डालें।|पासवर्ड सहेजा गया।|बदलाव की पुष्टि नहीं हुई। फिर लॉग इन करें।',
    id:'Masuk dengan nomor dan kata sandi|Gunakan kode SMS|Negara|Nomor ponsel|Kata sandi|Nomor terverifikasi dan email memakai kata sandi yang sama. Perubahan berlaku untuk keduanya.|Atur atau ganti kata sandi|Ulangi kata sandi|Periksa nomor dan kata sandi atau gunakan SMS.|Masukkan dua kali kata sandi yang sama, minimal 12 karakter.|Kata sandi tersimpan.|Perubahan belum dikonfirmasi. Masuk kembali.',
    ja:'電話番号とパスワードでログイン|SMSコードを使う|国|携帯電話番号|パスワード|確認済みの電話番号とメールのパスワードは共通です。変更は両方に適用されます。|パスワードを設定・変更|パスワードを再入力|番号とパスワードを確認するか、SMSを使用してください。|12文字以上の同じパスワードを2回入力してください。|保存しました。|変更を確認できません。再度ログインしてください。',
    ko:'전화번호와 비밀번호로 로그인|SMS 코드 사용|국가|휴대전화 번호|비밀번호|인증된 번호와 이메일의 비밀번호는 같습니다. 변경하면 둘 다 바뀝니다.|계정 비밀번호 설정 또는 변경|비밀번호 확인|번호와 비밀번호를 확인하거나 SMS를 사용하세요.|12자 이상의 같은 비밀번호를 두 번 입력하세요.|비밀번호 저장됨.|변경을 확인하지 못했습니다. 다시 로그인하세요.',
    zh:'使用手机号和密码登录|使用短信验证码|国家或地区|手机号|密码|已验证的号码和电子邮件共用密码，更改后两者都会更新。|设置或更改账户密码|重复密码|请检查号码和密码或使用短信。|请两次输入相同的密码，至少12个字符。|密码已保存。|未确认更改，请重新登录。',
    'zh-tw':'使用手機號碼和密碼登入|使用簡訊驗證碼|國家或地區|手機號碼|密碼|已驗證的號碼和電子郵件共用密碼，變更後兩者都會更新。|設定或變更帳戶密碼|再次輸入密碼|請檢查號碼和密碼或使用簡訊。|請輸入兩次相同的密碼，至少12個字元。|密碼已儲存。|未確認變更，請重新登入。'
  };
  const el = id => document.getElementById('verified-'+id);
  const locale = () => String(window.MATCH_LANG || document.documentElement.lang || 'en').toLowerCase();
  const t = key => (strings[locale()] || strings[locale().split('-')[0]] || strings.en).split('|')[fields.indexOf(key)];
  function paint() {
    document.querySelectorAll('[data-va]').forEach(node => { node.textContent=t(node.dataset.va); });
    if(el('switch')) el('switch').textContent=t(el('login').hidden?'login':'sms');
  }
  paint();
  for (const name of ['matchapp:languagechange','matchapp:langchange']) document.addEventListener(name,paint);
  const verified = (u,id,phone) => !!(id && u?.id===id && u.phone_confirmed_at && u.phone &&
    '+'+String(u.phone).replace(/^\+/,'')===phone);
  function bindProfile(read) {
    const box=el('settings'), form=el('save');
    if(!box || !form) return;
    const result=el('result'), button=form.querySelector('button');
    let active=null;
    function reset() {
      form.reset();
      box.querySelector('details').open=false;
      result.textContent='';
    }
    function sync() {
      const current=read();
      if(current?.uid!==active?.uid || current?.phone!==active?.phone) reset();
      active=current;
      box.hidden=!active;
    }
    window.addEventListener('pagehide',reset);
    box.querySelector('details').addEventListener('toggle',e=>{ if(!e.target.open) form.reset(); });
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(button.disabled || !active || box.hidden) return;
      const {uid,phone}=active;
      const password=el('new').value;
      if([...password].length<12 || !password.trim() || password!==el('repeat').value) {
        result.textContent=t('invalid');
        return;
      }
      button.disabled=true;
      form.reset();
      result.textContent='…';
      const same=()=>active?.uid===uid && active?.phone===phone;
      try {
        const auth=window.supabaseClient.auth;
        const before=await auth.getUser();
        if(!same() || before.error || !verified(before.data?.user,uid,phone)) throw Error();
        const changed=await auth.updateUser({password});
        if(changed.error || !verified(changed.data?.user,uid,phone)) throw Error();
        const after=await auth.getUser();
        if(after.error || !verified(after.data?.user,uid,phone)) throw Error();
        if(same()) result.textContent=t('saved');
      } catch (_) { if(same()) result.textContent=t('retry'); }
      finally { button.disabled=false; }
    });
    return sync;
  }
  window.MatchVerifiedAccess={bindProfile};
  const form=el('login'), toggle=el('switch');
  if(!form || !toggle) return;
  const select=el('country'), number=el('number'), button=form.querySelector('button'), message=el('message');
  let requested=false, generation=0;
  function countries() {
    const lib=window.libphonenumber;
    if(!lib && !requested) {
      requested=true;
      const script=document.createElement('script');
      script.src='/libphonenumber-max-1.12.25.js?v=1';
      script.onload=countries;
      document.head.append(script);
    }
    if(!lib || select.options.length) return;
    const region=(navigator.language.split('-')[1]||'').toUpperCase();
    const names=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames([locale()],{type:'region'}):null;
    const list=lib.getCountries().map(c=>[c,names?.of(c)||c]).sort((a,b)=>a[1].localeCompare(b[1]));
    for(const [code,name] of list) select.add(new Option(name+' (+'+lib.getCountryCallingCode(code)+')',code));
    select.value=list.some(([code])=>code===region)?region:locale().startsWith('pt')?'BR':'US';
    select.hidden=false;
  }
  function canonical() {
    const value=number.value.trim().replace(/[\s().-]/g,'').replace(/^00/,'+');
    if(/^\+[1-9]\d{7,14}$/.test(value)) return value;
    if(!/^\d{4,18}$/.test(value) || !select.value) return '';
    const parsed=window.libphonenumber?.parsePhoneNumberFromString(value,select.value);
    return parsed?.isValid() && parsed.countryCallingCode===window.libphonenumber.getCountryCallingCode(select.value)?parsed.number:'';
  }
  const panel=document.getElementById('phone-auth-panel'),modal=document.getElementById('main-auth-modal');
  function switchMode(login) {
    generation++;
    form.hidden=!login;
    el('sms').hidden=login;
    document.getElementById('phone-auth-help').hidden=login;
    toggle.setAttribute('aria-expanded',String(login));
    message.textContent='';
    el('password').value='';
    paint();
    if(login) {
      number.value=document.getElementById('phone-auth-number').value;
      document.getElementById('phone-auth-status').hidden=true;
      number.focus();
      countries();
    } else form.reset();
  }
  toggle.hidden=false;
  toggle.addEventListener('click',()=>switchMode(form.hidden));
  const clear=()=>{ if(!form.hidden) switchMode(false); };
  const observer=new MutationObserver(()=>{ if(panel.hidden || modal?.hidden || modal?.style.display==='none') clear(); });
  for(const node of [modal,panel]) if(node) observer.observe(node,{attributes:true,attributeFilter:['style','hidden']});
  window.addEventListener('pagehide',clear);
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(button.disabled || form.hidden || panel.hidden) return;
    const sequence=generation;
    const password=el('password').value;
    button.disabled=true;
    el('password').value='';
    message.textContent='…';
    try {
      const phone=canonical(), sb=window.supabaseClient;
      if(!phone || !password) throw Error();
      async function requireSignedOut() {
        const state=await sb.auth.getSession();
        if(state.error || !state.data || state.data.session || sequence!==generation) throw Error();
      }
      await requireSignedOut();
      // Keep the candidate in memory until the server confirms ownership, even on a shared device.
      const isolated=window.supabase.createClient(sb.supabaseUrl,sb.supabaseKey,{auth:{
        storageKey:'matchapp-verified-candidate',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false
      }});
      const response=await isolated.auth.signInWithPassword({phone,password});
      const session=response.data?.session, id=session?.user?.id;
      if(response.error || !session?.access_token || !session.refresh_token || !verified(session.user,id,phone)) throw Error();
      const checked=await isolated.auth.getUser(session.access_token);
      if(checked.error || !verified(checked.data?.user,id,phone)) throw Error();
      await requireSignedOut();
      const saved=await sb.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token});
      const state=await sb.auth.getSession();
      if(saved.error || state.error || !state.data?.session?.access_token || !verified(state.data.session.user,id,phone)) throw Error();
      if(sequence===generation) window.location.assign('/profile/profile.html?welcome=phone');
    } catch (_) {
      if(sequence===generation) message.textContent=t('failed');
    } finally { button.disabled=false; }
  });
})();
