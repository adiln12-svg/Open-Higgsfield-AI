// Home: the hero (halftone brain beside the giant wordmark), then sections laid
// out like a sports-club poster site: three big words,
// a full-width statement panel, swipeable studio cards with big lime numbers,
// and a closing panel with spread-out lime words and your latest work.
//
// Every section sits on the same background as the hero, on one 12-column grid
// with the same margins, spacing and type sizes.
//
// Photos and clips (optional): drop files into src/assets/home/ named intro, energy,
// image, video, cinema, lipsync, moodboards or library (.jpg/.png/.webp, or
// .mp4/.webm for a silent looping clip) and they are shown in that spot. Studio cards also show your latest work from that studio.
import { createHalftoneOrb } from '../lib/halftoneOrb.js';
import { createHalftoneFigure } from '../lib/halftoneFigure.js';
import { CAMERA_MAP } from '../lib/promptUtils.js';
import { t2iModels, t2vModels, v2vModels, lipsyncModels } from '../lib/models.js';

const go = (page) => window.dispatchEvent(new CustomEvent('navigate', { detail: { page } }));

const PHOTOS = Object.fromEntries(Object.entries(
    import.meta.glob('../assets/home/*.{jpg,jpeg,png,webp,mp4,webm}', { eager: true, query: '?url', import: 'default' })
).map(([path, url]) => [path.split('/').pop().replace(/\.\w+$/, '').toLowerCase(), url]));

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uniq = (list) => new Set(list.map((m) => m.name || m.label || m.id)).size;

function recentWork() {
    const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
    const items = [
        ...read('kie_history').map(e => ({ ...e, kind: 'image', studio: 'image' })),
        ...read('video_history').map(e => ({ ...e, kind: 'video', studio: 'video' })),
        ...read('cinema_history').map(e => ({ ...e, kind: 'image', studio: 'cinema' })),
        ...read('lipsync_history').map(e => ({ ...e, kind: 'video', studio: 'lipsync' })),
    ].filter(e => e && typeof e.url === 'string' && e.url.startsWith('https://'));
    items.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
    return items;
}

const CLIPS = {};

// Fills a section's background: your photo, else recent work, else the pattern.
function fillBackground(el, key, item) {
    const layer = document.createElement('div');
    layer.className = 'hp-bg';
    el.prepend(layer);
    const src = PHOTOS[key] || item?.url;
    if (!src) return;
    const own = Boolean(PHOTOS[key]);
    const isVideo = own ? /\.(mp4|webm)$/i.test(src.split('?')[0]) : item?.kind === 'video';
    const media = document.createElement(isVideo ? 'video' : 'img');
    media.onerror = () => media.remove(); // Kie links expire; the pattern shows instead
    if (isVideo) {
        // silent, looping, starts on its own
        media.muted = true; media.defaultMuted = true; media.loop = true; media.autoplay = true;
        media.playsInline = true; media.preload = 'auto';
        media.setAttribute('muted', ''); media.setAttribute('aria-hidden', 'true');
        const start = (url) => { media.src = url; media.play?.().catch(() => {}); };
        if (own) {
            // Our own clip is loaded whole first, so it loops smoothly in the app.
            // Loaded once per app run and reused each time Home opens.
            CLIPS[src] ||= fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => URL.createObjectURL(b));
            CLIPS[src].then(start, () => { delete CLIPS[src]; start(src); });
        } else start(src);
    } else { media.src = src; media.alt = ''; media.loading = own ? 'eager' : 'lazy'; }
    layer.appendChild(media);
}

const DOTS = `<span class="hp-dots" aria-hidden="true">${'<i></i>'.repeat(9)}</span>`;
const LINK = (label, page, cls = '') => `<button type="button" class="hp-link ${cls}" data-go="${page}">${label}<span aria-hidden="true">↗</span></button>`;

export function HomePage() {
    const page = document.createElement('div');
    page.className = 'home hp flex-1 w-full h-full overflow-y-auto overflow-x-hidden';
    const work = recentWork();
    const firstOf = (studio) => work.find((w) => w.studio === studio);
    const counts = { image: uniq(t2iModels), video: uniq([...t2vModels, ...v2vModels]), lipsync: uniq(lipsyncModels) };

    // ── Hero ──────────────────────────────────────────────────────────────
    const hero = document.createElement('section');
    hero.className = 'home-hero';
    hero.innerHTML = `
        <div class="home-hero-top">
            <span class="mono-tag">[ AI image &amp; video studio ]</span>
        </div>
        <div class="home-hero-main">
            <h1 class="home-wordmark" aria-label="Vantage">vantage</h1>
        </div>
        <div class="home-hero-bottom">
            <p class="home-statement">
                <span class="dim">vantage</span> { turns one prompt into } <span class="dim">images, films and voices that feel real</span>
            </p>
            <div class="home-ctas">
                <button type="button" class="cta-generate home-cta" data-go="image">Start creating<span class="cta-arrow">↗</span></button>
                <button type="button" class="ghost-pill home-ghost" data-go="video">Make a video <span aria-hidden="true">→</span></button>
            </div>
        </div>
    `;
    const canvas = document.createElement('canvas');
    canvas.className = 'home-orb';
    canvas.setAttribute('aria-hidden', 'true');
    hero.prepend(canvas);
    page.appendChild(hero);
    // Everything below the hero sits on one layer that carries the hero's
    // dot texture and soft glow, so the page reads as one background.
    const rest = document.createElement('div');
    rest.className = 'hp-rest';
    page.appendChild(rest);
    createHalftoneOrb(canvas, hero);
    // Sections below the hero are one screen tall: share the scroll area's
    // exact height with the stylesheet.
    let fitTitle = () => {};
    const setHeight = () => {
        if (!page.clientHeight) return;
        page.style.setProperty('--hp-h', `${page.clientHeight}px`);
        requestAnimationFrame(() => fitTitle());
    };
    new ResizeObserver(setHeight).observe(page);

    // Every section below the hero opens with the same header row: a thin rule,
    // an index number, a label and a note, all on the page's 12-column grid.
    const head = (n, label, note = '') => `
        <div class="hp-head"><span>[ ${n} ]</span><span class="hp-head-label">${label}</span><span class="hp-head-note">${note}</span></div>`;
    const PRIMARY = (label, pg) => `<button type="button" class="cta-generate home-cta" data-go="${pg}">${label}<span class="cta-arrow">↗</span></button>`;
    const GHOST = (label, pg) => `<button type="button" class="ghost-pill home-ghost" data-go="${pg}">${label} <span aria-hidden="true">→</span></button>`;

    // ── 01 Three big words ───────────────────────────────────────────────
    const intro = document.createElement('section');
    intro.className = 'hp-sec hp-intro';
    intro.innerHTML = `
        ${head('01', 'How it works', 'Three steps')}
        <div class="hp-words">
            <div><h2>Imagine.</h2><p>Start with a few words<br>or a reference</p></div>
            <div class="is-lime"><h2>Direct.</h2><p>Pick the model, the frame<br>and the look</p></div>
            <div><h2>Create.</h2><p>Images, films and voices<br>in minutes</p></div>
        </div>
        <div class="hp-intro-bottom">
            <div class="hp-actions">${PRIMARY('Start creating', 'image')}</div>
            <span class="hp-intro-mark">${DOTS}</span>
        </div>
    `;
    if (PHOTOS.intro) { intro.classList.add('has-photo'); fillBackground(intro, 'intro'); }
    rest.appendChild(intro);

    // ── 02 Statement ─────────────────────────────────────────────────────
    const energy = document.createElement('section');
    energy.className = 'hp-sec hp-energy';
    energy.innerHTML = `
        ${head('02', 'One place', 'Every tool you need')}
        <div class="hp-energy-top">
            <div>
                <h2>Experience the true<br>power of <span class="is-lime">one prompt</span></h2>
                <p>Fast, precise and surprisingly fun. Whether you need a single campaign still, a moving shot for social or a talking portrait, the newest models are ready for your next idea.</p>
            </div>
        </div>
        <div class="hp-energy-bottom">
            <div class="hp-actions">${PRIMARY('Open Image Studio', 'image')}</div>
        </div>
    `;
    if (PHOTOS.energy) fillBackground(energy, 'energy');
    // the dotted figure rising out of the bottom-right corner
    const figure = document.createElement('canvas');
    figure.className = 'hp-figure';
    figure.setAttribute('aria-hidden', 'true');
    energy.prepend(figure);
    rest.appendChild(energy);
    createHalftoneFigure(figure, energy);

    // ── 03 Studio cards ──────────────────────────────────────────────────
    const studios = [
        { page: 'image', name: 'Image Studio', blurb: 'Text to image and photo edits', nums: [[counts.image, 'models'], ['4K', 'max size']] },
        { page: 'video', name: 'Video Studio', blurb: 'References, frames and your own clips', nums: [[counts.video, 'models'], ['@', 'tag references']] },
        { page: 'cinema', name: 'Cinema Studio', blurb: 'Choose a camera, lens and focal length', nums: [[Object.keys(CAMERA_MAP).length, 'camera bodies'], ['4K', 'stills']] },
        { page: 'lipsync', name: 'Lip Sync', blurb: 'Make a portrait talk', nums: [[counts.lipsync, 'models'], ['1', 'photo needed']] },
        { page: 'moodboards', name: 'Moodboards', blurb: 'Keep the look consistent', nums: [['30', 'pictures each'], ['∞', 'boards']] },
    ];
    const team = document.createElement('section');
    team.className = 'hp-sec hp-team';
    team.innerHTML = `
        ${head('03', 'Studios', 'Create like a pro')}
        <div class="hp-team-top">
            <h2 class="hp-title">Pick where<br>to <span class="is-lime">start</span></h2>
            <button type="button" class="ghost-pill home-ghost hp-swipe">Swipe to see all <span class="hp-round" aria-hidden="true">→</span></button>
        </div>
        <div class="hp-cards">
            ${studios.map((s, i) => `
                <article class="hp-card hp-surface" data-go="${s.page}" data-key="${s.page}" tabindex="0" role="button" aria-label="Open ${s.name}">
                    <div class="hp-card-top"><span class="hp-card-index">[ 0${i + 1} ]</span><span class="hp-card-link">Open <span aria-hidden="true">↗</span></span></div>
                    <div class="hp-card-foot">
                        <div class="hp-card-name">${DOTS}<h4>${s.name}</h4><p>${s.blurb}</p></div>
                        <div class="hp-card-nums">${s.nums.map(([n, l]) => `<span><b>${esc(n)}</b><small>${esc(l)}</small></span>`).join('')}</div>
                    </div>
                </article>`).join('')}
        </div>
    `;
    team.querySelectorAll('.hp-card').forEach((card) => {
        const key = card.dataset.key, item = firstOf(key);
        if (PHOTOS[key] || item) { card.classList.add('has-media'); fillBackground(card, key, item); }
    });
    const cards = team.querySelector('.hp-cards');
    team.querySelector('.hp-swipe').onclick = () => {
        const atEnd = cards.scrollLeft + cards.clientWidth >= cards.scrollWidth - 8;
        cards.scrollTo({ left: atEnd ? 0 : cards.scrollLeft + cards.clientWidth * 0.8, behavior: 'smooth' });
    };
    rest.appendChild(team);

    // "Pick where to start" grows to fill the space above the cards: its top
    // stays put, its last line ends a short gap above the cards, and the swipe
    // button's bottom edge lines up with that last line's baseline.
    const title = team.querySelector('.hp-title');
    const swipe = team.querySelector('.hp-swipe');
    const baseMark = document.createElement('span');
    baseMark.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    title.appendChild(baseMark);
    fitTitle = () => {
        title.style.fontSize = '';
        swipe.style.marginBottom = '';
        if (!title.offsetHeight || window.innerWidth <= 860) return;
        const gap = Math.min(64, Math.max(40, window.innerWidth * 0.04));
        const maxWidth = team.querySelector('.hp-team-top').clientWidth - swipe.offsetWidth - 48;
        for (let i = 0; i < 3; i++) {
            const size = parseFloat(getComputedStyle(title).fontSize);
            const top = title.getBoundingClientRect().top;
            const toBase = baseMark.getBoundingClientRect().bottom - top;
            const room = cards.getBoundingClientRect().top - gap - top;
            let next = size * (room / toBase);
            next = Math.min(next, size * (maxWidth / title.scrollWidth), 200);
            title.style.fontSize = `${Math.max(36, Math.floor(next))}px`;
        }
        const tb = title.getBoundingClientRect().bottom;
        swipe.style.marginBottom = `${Math.max(0, tb - baseMark.getBoundingClientRect().bottom)}px`;
    };
    document.fonts?.ready.then(() => fitTitle());

    // ── 04 Latest work ───────────────────────────────────────────────────
    const close = document.createElement('section');
    close.className = 'hp-sec hp-court';
    const thumbs = work.filter((w) => w.kind === 'image').slice(0, 3);
    close.innerHTML = `
        ${head('04', 'Latest work', 'Your library')}
        <h2 class="hp-spread"><span>Make</span><span>Your</span><span class="is-lime">Next</span><span>Move</span></h2>
        <div class="hp-court-bottom">
            <div class="hp-actions">${PRIMARY('Open library', 'library')}${GHOST('Moodboards', 'moodboards')}</div>
            <div class="hp-thumbs">
                ${thumbs.map((t) => `<button type="button" class="hp-thumb" data-go="library"><img src="${esc(t.url)}" alt="" loading="lazy"></button>`).join('')}
            </div>
        </div>
    `;
    close.querySelectorAll('.hp-thumbs img').forEach((img) => { img.onerror = () => img.parentElement.remove(); });
    if (PHOTOS.library) fillBackground(close, 'library');
    rest.appendChild(close);

    const foot = document.createElement('footer');
    foot.className = 'home-foot hp-foot';
    foot.innerHTML = `<span class="wordmark">vant<span class="serif-i">age</span></span><span class="mono-tag">powered by kie.ai</span>`;
    rest.appendChild(foot);

    page.querySelectorAll('[data-go]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); go(b.dataset.go); };
        if (b.tagName === 'ARTICLE') b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(b.dataset.go); } };
    });
    return page;
}
