// Site-wide password lock. Runs on Netlify's edge before anything else, so
// without the password nothing of the app (HTML, JS, the media proxy) is
// served -- only the unlock form below.
//
// Set the password in Netlify: Site configuration -> Environment variables
// -> SITE_PASSWORD (at least 20 characters). It is never stored in the repo.
// Changing it signs out every browser at once.
//
// Fails closed: if SITE_PASSWORD is missing or too short, the site stays
// locked and says so.

const COOKIE = '__Host-site_auth';
const SESSION_DAYS = 30;
const MIN_LENGTH = 20;
const UNLOCK_PATH = '/__unlock';
const LOCK_PATH = '/__lock';

const encoder = new TextEncoder();

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

// Session token = "<expiry ms>.<HMAC(password, 'site-auth:' + expiry)>"
async function makeToken(password) {
  const exp = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  return `${exp}.${await hmacHex(password, `site-auth:${exp}`)}`;
}

async function validToken(password, token) {
  const [exp, sig] = String(token || '').split('.');
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmacHex(password, `site-auth:${exp}`));
}

const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

function page(status, message, { form = true } = {}) {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Locked</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#050505;color:#fff;font-family:system-ui,-apple-system,Segoe UI,sans-serif}
  form,div.box{width:min(360px,90vw);background:#111;border:1px solid #222;border-radius:20px;padding:32px;box-sizing:border-box}
  h1{font-size:18px;letter-spacing:.15em;text-transform:uppercase;margin:0 0 20px;text-align:center}
  input{width:100%;box-sizing:border-box;padding:14px 16px;border-radius:12px;border:1px solid #333;background:#000;color:#fff;font-size:15px}
  button{width:100%;margin-top:14px;padding:14px;border:0;border-radius:12px;background:#ff2d2d;color:#000;font-weight:800;font-size:15px;cursor:pointer}
  p{color:#f88;font-size:13px;text-align:center;margin:14px 0 0}
</style></head><body>
${form ? `<form method="POST" action="${UNLOCK_PATH}">
  <h1>Locked</h1>
  <input type="password" name="password" autocomplete="current-password" placeholder="Password" autofocus required>
  <button type="submit">Unlock</button>
  ${message ? `<p>${message}</p>` : ''}
</form>` : `<div class="box"><h1>Locked</h1><p>${message}</p></div>`}
</body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...SECURITY_HEADERS } });
}

export default async (request, context) => {
  // Read the password via Netlify's API, falling back to Deno's env.
  let password = '';
  try { password = globalThis.Netlify?.env?.get?.('SITE_PASSWORD') || ''; } catch { /* not available */ }
  if (!password) {
    try { password = globalThis.Deno?.env?.get?.('SITE_PASSWORD') || ''; } catch { /* not permitted */ }
  }
  if (!password) {
    return page(503, `Site locked: SITE_PASSWORD is not set for the live site. Add it in Netlify's environment variables (keys and secrets), then redeploy.`, { form: false });
  }
  if (password.length < MIN_LENGTH) {
    return page(503, `Site locked: SITE_PASSWORD is set but too short. Use at least ${MIN_LENGTH} characters, then redeploy.`, { form: false });
  }

  const url = new URL(request.url);

  if (url.pathname === LOCK_PATH) {
    return new Response(null, {
      status: 303,
      headers: { Location: '/', 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`, ...SECURITY_HEADERS },
    });
  }

  if (url.pathname === UNLOCK_PATH && request.method === 'POST') {
    let supplied = '';
    try { supplied = String((await request.formData()).get('password') || ''); } catch { /* bad form */ }
    // Compare HMACs so the comparison takes the same time whatever was typed.
    const ok = safeEqual(await hmacHex(password, `check:${supplied}`), await hmacHex(password, `check:${password}`));
    if (!ok) {
      await new Promise(r => setTimeout(r, 1500)); // slow down guessing
      return page(401, 'Wrong password.');
    }
    return new Response(null, {
      status: 303,
      headers: {
        Location: '/',
        'Set-Cookie': `${COOKIE}=${await makeToken(password)}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`,
        ...SECURITY_HEADERS,
      },
    });
  }

  if (await validToken(password, readCookie(request, COOKIE))) {
    return context.next();
  }
  return page(401, '');
};


