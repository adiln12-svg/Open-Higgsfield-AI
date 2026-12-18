import { BackendModal } from './BackendModal.js';
import { logoutBackend } from '../lib/api.js';
import { isGuest } from '../lib/guest.js';

// Top bar: wordmark on the left, a floating pill menu in the middle (the
// current page is the highlighted pill), key + sign-out pills on the right.
// On small screens the pill menu moves to its own scrollable row.
export function Header(navigate, startPage = 'library') {
    const header = document.createElement('header');
    header.className = 'site-header w-full z-50 sticky top-0';

    const items = ['Home', 'Image', 'Video', 'Lip Sync', 'Cinema Studio', 'Moodboards', 'Library', 'Logs'];
    const pageForItem = { 'Home': 'home', 'Library': 'library', 'Image': 'image', 'Video': 'video', 'Lip Sync': 'lipsync', 'Cinema Studio': 'cinema', 'Moodboards': 'moodboards', 'Logs': 'logs' };
    const startItem = Object.keys(pageForItem).find(k => pageForItem[k] === startPage) || 'Home';

    const bar = document.createElement('div');
    bar.className = 'w-full flex items-center justify-between gap-4 px-4 md:px-8 h-16 md:h-[72px]';

    // Wordmark: "vant" in the sans, "age" in the italic serif
    const logo = document.createElement('button');
    logo.type = 'button';
    logo.className = 'wordmark shrink-0 text-[22px] md:text-2xl text-white leading-none';
    logo.innerHTML = `vant<span class="serif-i text-white/60">age</span>`;
    logo.title = 'Home';

    const makeMenu = (extraClass) => {
        const nav = document.createElement('nav');
        nav.className = `pill-nav ${extraClass}`;
        const links = {};
        items.forEach(name => {
            const a = document.createElement('a');
            a.textContent = name;
            a.dataset.item = name;
            a.className = 'pill-nav-item';
            a.onclick = () => { activate(name); navigate(pageForItem[name]); };
            links[name] = a;
            nav.appendChild(a);
        });
        return { nav, links };
    };
    const desktop = makeMenu('hidden lg:flex');
    const mobile = makeMenu('flex lg:hidden mobile-nav');

    function activate(name) {
        for (const set of [desktop.links, mobile.links]) {
            Object.entries(set).forEach(([label, link]) => link.classList.toggle('is-active', label === name));
        }
        mobile.links[name]?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
    }
    logo.onclick = () => { activate('Home'); navigate('home'); };
    // Pages can also navigate (e.g. the Home page's buttons); keep the menu in step.
    window.addEventListener('navigate', (e) => {
        const name = Object.keys(pageForItem).find(k => pageForItem[k] === e.detail?.page);
        if (name) activate(name);
    });

    const right = document.createElement('div');
    right.className = 'flex items-center gap-2 shrink-0';

    // Kie.ai key settings
    const keyBtn = document.createElement('button');
    keyBtn.type = 'button';
    keyBtn.className = 'ghost-pill icon-only';
    keyBtn.title = 'Kie.ai API key';
    keyBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3m-3-3l-2.25-2.25"/></svg>`;
    keyBtn.onclick = () => {
        const existing = document.querySelector('.backend-modal-overlay');
        if (existing) existing.remove();
        else { const m = BackendModal(); m.classList.add('backend-modal-overlay'); document.body.appendChild(m); }
    };

    // Sign out: forget the key in this browser, then re-lock the site
    // (/__lock clears the site password, see netlify/edge-functions/site-lock.js).
    const signOutBtn = document.createElement('button');
    signOutBtn.type = 'button';
    signOutBtn.className = 'ghost-pill';
    signOutBtn.textContent = 'Sign out';
    signOutBtn.onclick = async () => {
        signOutBtn.disabled = true;
        signOutBtn.textContent = 'Signing out…';
        if (!isGuest()) localStorage.removeItem('kie_key');
        try { await logoutBackend(); } catch { /* no backend */ }
        window.location.href = '/__lock';
    };

    if (isGuest()) {
        // Guests get a label instead of the key button.
        const tag = document.createElement('span');
        tag.className = 'eyebrow';
        tag.textContent = 'Guest preview';
        right.appendChild(tag);
    } else {
        right.appendChild(keyBtn);
    }
    right.appendChild(signOutBtn);

    bar.appendChild(logo);
    bar.appendChild(desktop.nav);
    bar.appendChild(right);
    header.appendChild(bar);

    const mobileRow = document.createElement('div');
    mobileRow.className = 'lg:hidden px-4 pb-3';
    mobileRow.appendChild(mobile.nav);
    header.appendChild(mobileRow);

    activate(startItem);
    return header;
}
