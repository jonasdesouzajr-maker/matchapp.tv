'use strict';

// The browser config may supply only MatchApp's public client key. Never infer
// a credential destination from HTML, accept another role or follow redirects.
const origin = 'https://zkymvqrmbabngsqblyye.supabase.co';
function publicKey(source) {
  const key = source.match(/\bSUPABASE_ANON_KEY\s*=\s*["'](eyJ[\w-]+\.[\w-]+\.[\w-]+)["']/)?.[1];
  if (!key || key.length > 2048) return null;
  try {
    const claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
    if (claims.role !== 'anon' || claims.ref !== 'zkymvqrmbabngsqblyye') return null;
    return key;
  } catch { return null; }
}

module.exports = {origin, publicKey};
