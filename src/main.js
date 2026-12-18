import '@fontsource-variable/inter-tight';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/geist-mono/400.css';
import './style.css';
import { Header } from './components/Header.js';
import { ImageStudio } from './components/ImageStudio.js';
import { BackendModal } from './components/BackendModal.js';
import { AuthModal } from './components/AuthModal.js';
import { installMediaFallback } from './lib/mediaProxy.js';
import { loadRole, isGuest } from './lib/guest.js';
import { installDesktopUpdates } from './lib/desktopUpdate.js';
import { installErrorCapture } from './lib/logs.js';

// Previews of kie.ai results fall back to this site's media proxy when the
// result host is blocked on the visitor's network.
// Errors anywhere in the app go to the Errors log (Logs page).
installErrorCapture();
installMediaFallback();
// Mac app only: shows the "Update available" bar.
installDesktopUpdates();

const app = document.querySelector('#app');
let contentArea;
let booted = false;

// Router. Pages load on demand; if another page is chosen while one is
// still loading, only the latest choice is shown (no two pages at once).
const PAGES = {
  home: () => import('./components/HomePage.js').then(m => m.HomePage),
  image: () => Promise.resolve(ImageStudio),
  video: () => import('./components/VideoStudio.js').then(m => m.VideoStudio),
  library: () => import('./components/LibraryPage.js').then(m => m.LibraryPage),
  moodboards: () => import('./components/MoodboardsPage.js').then(m => m.MoodboardsPage),
  cinema: () => import('./components/CinemaStudio.js').then(m => m.CinemaStudio),
  lipsync: () => import('./components/LipSyncStudio.js').then(m => m.LipSyncStudio),
  logs: () => import('./components/LogsPage.js').then(m => m.LogsPage),
};
let navToken = 0;

function navigate(page) {
  if (!contentArea || !PAGES[page]) return;
  const token = ++navToken;
  contentArea.innerHTML = '';
  PAGES[page]()
    .then((Page) => {
      if (token !== navToken) return;
      contentArea.innerHTML = '';
      contentArea.appendChild(Page());
    })
    .catch((e) => {
      if (token !== navToken) return;
      console.error('[Vantage] Page failed to open:', e);
      import('./lib/logs.js').then(({ logError }) => logError({ source: 'App', message: `The ${page} page failed to open: ${e?.message || e}`, detail: { stack: e?.stack } }));
      contentArea.innerHTML = '<p class="lede" style="text-align:center;padding:80px 20px">This page could not open. Try again, or restart Vantage.</p>';
    });
}

// Event Listener for Navigation
window.addEventListener('navigate', (e) => {
  navigate(e.detail.page);
});

// --- Sign-in gate -------------------------------------------------------
// Nothing in the app renders until the visitor either signs in with their
// content-factory account (first name + PIN) or enters their own kie.ai API
// key. The session cookie is httpOnly, so the only way to know is to ask the
// backend's /session endpoint, which answers 401 when there is no valid
// session (and fails outright when the site has no backend).
const hasKieKey = () => Boolean(localStorage.getItem('kie_key'));

async function hasValidSession() {
  try {
    const res = await fetch('/.netlify/functions/session', { credentials: 'include' });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return Boolean(data && data.ok);
  } catch {
    return false;
  }
}

function showCheckingScreen() {
  app.innerHTML = '';
  const screen = document.createElement('div');
  screen.className = 'flex-1 flex items-center justify-center';
  screen.innerHTML = '<p class="text-muted text-xs font-bold uppercase tracking-widest animate-pulse">Loading…</p>';
  app.appendChild(screen);
}

function showSignInGate() {
  app.innerHTML = '';
  const screen = document.createElement('div');
  screen.className = 'flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center';
  screen.innerHTML = `
    <h1 class="text-3xl md:text-5xl font-black text-white tracking-widest uppercase">Vantage</h1>
    <p class="text-secondary text-sm font-medium tracking-wide opacity-60">AI Image &amp; Video Studio — enter your kie.ai key to continue.</p>
  `;
  app.appendChild(screen);

  // AuthModal asks for a kie.ai API key (stored in this browser only) and
  // offers the content-factory sign-in as an alternative. Generation then
  // goes straight from the browser to kie.ai, so no backend is needed.
  AuthModal(() => bootApp('home'));
  // If the visitor switches to the sign-in form, it has nothing to cancel
  // back to behind the gate.
  new MutationObserver(() => document.querySelector('#cf-cancel-btn')?.remove())
    .observe(document.body, { childList: true });
}

function bootApp(startPage = 'library') {
  if (booted) return;
  booted = true;

  app.innerHTML = '';
  // Pass navigate to Header so links work
  app.appendChild(Header(navigate, startPage));

  contentArea = document.createElement('main');
  contentArea.id = 'content-area';
  contentArea.className = 'flex-1 relative w-full overflow-hidden flex flex-col bg-app-bg';
  app.appendChild(contentArea);

  // Initial Route (key-only visitors have no shared library, so they start
  // in the Image studio)
  navigate(startPage);
}

// Boot sequence: check the session first, render the app only when
// signed in, otherwise show nothing but the sign-in screen.
showCheckingScreen();
Promise.all([hasValidSession(), loadRole()]).then(([ok]) => {
  if (ok || hasKieKey() || isGuest()) bootApp('home');
  else showSignInGate();
});
