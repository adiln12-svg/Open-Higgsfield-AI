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
//
// Optional guest password: GUEST_PASSWORD (at least 12 characters, different
// from SITE_PASSWORD). It opens the site in "guest preview" mode for 7 days:
// visitors can look around but the app turns off uploading and generating.
// Changing or deleting GUEST_PASSWORD signs every guest out at once.

const COOKIE = '__Host-site_auth';
const SESSION_DAYS = 30;
const GUEST_DAYS = 7;
const MIN_LENGTH = 20;
const GUEST_MIN_LENGTH = 12;
const UNLOCK_PATH = '/__unlock';
const LOCK_PATH = '/__lock';
const STATUS_PATH = '/__lock-status';
const SW_PATH = '/__lock-sw.js';
const AUTH_HEADER = 'x-site-auth';

// SameSite=Lax, not Strict: the site also sits behind Netlify's own login,
// which brings visitors back via app.netlify.com (a cross-site hop), and
// browsers drop Strict cookies on that. Lax is still never sent on
// cross-site POSTs or in iframes.
const COOKIE_ATTRS = 'Path=/; HttpOnly; Secure; SameSite=Lax';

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

// Guest token = "g<expiry ms>.<HMAC(guest password, 'guest-auth:' + expiry)>"
async function makeGuestToken(guestPassword) {
  const exp = Date.now() + GUEST_DAYS * 24 * 60 * 60 * 1000;
  return `g${exp}.${await hmacHex(guestPassword, `guest-auth:${exp}`)}`;
}

async function validGuestToken(guestPassword, token) {
  if (!guestPassword) return false;
  const m = /^g(\d+)\.([0-9a-f]+)$/.exec(String(token || ''));
  if (!m || Number(m[1]) < Date.now()) return false;
  return safeEqual(m[2], await hmacHex(guestPassword, `guest-auth:${m[1]}`));
}

// Which role a token opens the site as: 'owner', 'guest' or '' (locked).
async function roleFor(password, guestPassword, token) {
  if (await validToken(password, token)) return 'owner';
  if (await validGuestToken(guestPassword, token)) return 'guest';
  return '';
}

const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

// Netlify's own login layer in front of this site drops cookies it did not
// set, so the unlock cannot rely on a cookie alone. This service worker
// keeps the unlock token and adds it as a header to the site's own GET
// requests (and to fetches from its pages). It never touches other sites.
const SW_SOURCE = `
const STORE = 'site-lock', KEY = '/__site-token';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
const getToken = async () => { const r = await (await caches.open(STORE)).match(KEY); return r ? r.text() : ''; };
self.addEventListener('message', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(STORE);
    if (e.data && e.data.token) await c.put(KEY, new Response(e.data.token)); else await c.delete(KEY);
    if (e.ports[0]) e.ports[0].postMessage('ok');
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname === '${SW_PATH}') return;
  // Only add the unlock to same-site navigations that are plain GETs, so a
  // form on another website can never act with it.
  if (req.mode === 'navigate' && req.method !== 'GET') return;
  e.respondWith((async () => {
    if (url.pathname === '${LOCK_PATH}') { await (await caches.open(STORE)).delete(KEY); return fetch(req); }
    const token = await getToken();
    if (!token) return fetch(req);
    const headers = new Headers(req.headers); headers.set('${AUTH_HEADER}', token);
    if (req.mode === 'navigate') {
      return fetch(new Request(req.url, { method: 'GET', headers, credentials: 'include', redirect: 'manual' }));
    }
    const init = { method: req.method, headers, credentials: req.credentials, redirect: req.redirect, cache: req.cache };
    if (req.method !== 'GET' && req.method !== 'HEAD') init.body = await req.clone().arrayBuffer();
    return fetch(new Request(req.url, init));
  })());
});`;

function json(status, body, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...SECURITY_HEADERS, ...extra } });
}

// Submits the form with fetch so the page can say exactly what happened.
// Without JavaScript the form still posts normally.
const UNLOCK_SCRIPT = `
const form = document.getElementById('unlock');
const msg = document.getElementById('msg');
const btn = form.querySelector('button');
const say = (t, ok) => { msg.textContent = t; msg.style.color = ok ? '#8f8' : '#f88'; };
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  btn.disabled = true; btn.textContent = 'Checking...'; say('', true);
  try {
    const res = await fetch('${UNLOCK_PATH}', {
      method: 'POST', credentials: 'same-origin', redirect: 'manual',
      headers: { 'x-site-lock': '1' },
      body: new URLSearchParams({ password: form.password.value }),
    });
    const type = res.headers.get('content-type') || '';
    if (res.type === 'opaqueredirect' || !type.includes('json')) {
      say('Blocked before reaching the lock (code N' + (res.status || 'R') + '). Make sure you are logged in to Netlify, then try again.');
      return;
    }
    const data = await res.json();
    if (!data.ok) { say('Wrong password.'); return; }
    say('Unlocked. Opening...', true);
    if (!('serviceWorker' in navigator)) { say('This browser cannot keep the unlock (code S0). Try Chrome, Edge, Safari or Firefox, not a private window.'); return; }
    const reg = await navigator.serviceWorker.register('${SW_PATH}', { scope: '/' });
    await navigator.serviceWorker.ready;
    const worker = reg.active || reg.waiting || reg.installing;
    await new Promise((resolve) => { const ch = new MessageChannel(); ch.port1.onmessage = resolve; worker.postMessage({ token: data.token }, [ch.port2]); setTimeout(resolve, 3000); });
    const st = await fetch('${STATUS_PATH}', { credentials: 'same-origin', cache: 'no-store', headers: { '${AUTH_HEADER}': data.token } }).then(r => r.json()).catch(() => ({}));
    if (!st.unlocked) {
      const names = (st.cookieNames || []).join(', ') || 'none';
      say('Password accepted, but the unlock was not kept (code C2; cookies the site received: ' + names + ').');
      return;
    }
    window.location.replace('/');
  } catch (err) {
    say('Could not reach the lock (code F): ' + (err && err.message || err));
  } finally {
    btn.disabled = false; btn.textContent = 'Unlock';
  }
});`;

function page(status, message, { form = true } = {}) {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Vantage — Locked</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:radial-gradient(900px 500px at 50% -10%,rgba(255,90,31,.14),transparent 60%),#060606;color:#f4f1ec;font-family:system-ui,-apple-system,Segoe UI,sans-serif}
  form,div.box{width:min(360px,90vw);background:linear-gradient(180deg,#181818,#0c0c0c);border:1px solid rgba(255,255,255,.1);border-radius:28px;padding:36px;box-sizing:border-box}
  h1{font-size:34px;font-weight:400;letter-spacing:-.04em;margin:0 0 4px;text-align:center}h1 i{font-family:Georgia,serif;color:rgba(244,241,236,.55)}.sub{color:rgba(244,241,236,.45);font-size:13px;text-align:center;margin:0 0 22px}
  input{width:100%;box-sizing:border-box;padding:14px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:#000;color:#fff;font-size:15px}
  button{width:100%;margin-top:14px;padding:14px;border:0;border-radius:999px;background:#f4f1ec;color:#0b0b0b;font-weight:600;font-size:15px;cursor:pointer}
  p{color:#f88;font-size:13px;text-align:center;margin:14px 0 0}
</style></head><body>
${form ? `<form id="unlock" method="POST" action="${UNLOCK_PATH}">
  <h1>vant<i>age</i></h1><p class="sub">This studio is private</p>
  <input type="password" name="password" autocomplete="current-password" placeholder="Password" autofocus required>
  <button type="submit">Unlock</button>
  <p id="msg">${message || ''}</p>
</form><script>${UNLOCK_SCRIPT}</script>` : `<div class="box"><h1>vant<i>age</i></h1><p>${message}</p></div>`}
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
  // Optional guest password; ignored unless long enough and not the owner's.
  let guestPassword = '';
  try { guestPassword = globalThis.Netlify?.env?.get?.('GUEST_PASSWORD') || ''; } catch { /* not available */ }
  if (!guestPassword) {
    try { guestPassword = globalThis.Deno?.env?.get?.('GUEST_PASSWORD') || ''; } catch { /* not permitted */ }
  }
  if (guestPassword.length < GUEST_MIN_LENGTH || guestPassword === password) guestPassword = '';

  const url = new URL(request.url);

  if (url.pathname === LOCK_PATH) {
    // The unlock cookie is also set through Netlify's cookie API (a raw
    // Set-Cookie header can be dropped on the way out), so it has to be
    // cleared the same way, or signing out leaves the site unlocked.
    try { context?.cookies?.delete?.({ name: COOKIE, path: '/' }); } catch { /* API not available */ }
    try {
      context?.cookies?.set?.({ name: COOKIE, value: '', path: '/', httpOnly: true, secure: true, sameSite: 'Lax', maxAge: 0, expires: new Date(0) });
    } catch { /* API not available */ }
    return new Response(null, {
      status: 303,
      headers: { Location: '/', 'Set-Cookie': `${COOKIE}=; Max-Age=0; ${COOKIE_ATTRS}`, ...SECURITY_HEADERS },
    });
  }

  if (url.pathname === UNLOCK_PATH && request.method === 'POST') {
    let supplied = '';
    try { supplied = String((await request.formData()).get('password') || ''); } catch { /* bad form */ }
    // Compare HMACs so the comparison takes the same time whatever was typed.
    const ok = safeEqual(await hmacHex(password, `check:${supplied}`), await hmacHex(password, `check:${password}`));
    const guestOk = !ok && Boolean(guestPassword)
      && safeEqual(await hmacHex(guestPassword, `check:${supplied}`), await hmacHex(guestPassword, `check:${guestPassword}`));
    const wantsJson = request.headers.get('x-site-lock') === '1';
    if (!ok && !guestOk) {
      await new Promise(r => setTimeout(r, 1500)); // slow down guessing
      if (wantsJson) return json(401, { ok: false });
      return page(401, 'Wrong password.');
    }
    const days = guestOk ? GUEST_DAYS : SESSION_DAYS;
    const token = guestOk ? await makeGuestToken(guestPassword) : await makeToken(password);
    const cookie = `${COOKIE}=${token}; Max-Age=${days * 86400}; ${COOKIE_ATTRS}`;
    // Also set it through Netlify's cookie API, in case a raw Set-Cookie
    // header is dropped on the way out.
    try {
      context?.cookies?.set?.({ name: COOKIE, value: token, path: '/', httpOnly: true, secure: true, sameSite: 'Lax', maxAge: days * 86400 });
    } catch { /* API not available */ }
    if (wantsJson) return json(200, { ok: true, token }, { 'Set-Cookie': cookie });
    return new Response(null, {
      status: 303,
      headers: {
        Location: '/',
        'Set-Cookie': cookie,
        ...SECURITY_HEADERS,
      },
    });
  }

  if (url.pathname === SW_PATH) {
    return new Response(SW_SOURCE, { status: 200, headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Service-Worker-Allowed': '/', ...SECURITY_HEADERS } });
  }

  const role = await roleFor(password, guestPassword, request.headers.get(AUTH_HEADER) || '')
    || await roleFor(password, guestPassword, readCookie(request, COOKIE));
  const unlocked = Boolean(role);
  // Lets the unlock script check that the browser kept the cookie.
  if (url.pathname === STATUS_PATH) {
    // Cookie *names* only (never values), to see where the unlock cookie is lost.
    const cookieNames = (request.headers.get('cookie') || '').split(';').map(c => c.trim().split('=')[0]).filter(Boolean);
    return json(200, { unlocked, role, cookieNames });
  }
  if (unlocked) {
    return context.next();
  }
  return page(401, '');
};


