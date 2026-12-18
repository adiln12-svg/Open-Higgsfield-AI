// Home: hero with an animated halftone "orb" beside a giant wordmark, a curved
// gallery of recent work (or placeholder art), then the studios as numbered rows.
import { createHalftoneOrb } from '../lib/halftoneOrb.js';

const go = (page) => window.dispatchEvent(new CustomEvent('navigate', { detail: { page } }));

const ART_MODELS = ['Seedance 2.5', 'HappyWan Prime', 'Kling 4.5', 'Nano Banana 3', 'Seedream 5.5', 'GPT Image 2.6', 'Ideogram 4.6'];

function recentWork() {
    const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
    const items = [
        ...read('kie_history').map(e => ({ ...e, kind: 'image' })),
        ...read('video_history').map(e => ({ ...e, kind: 'video' })),
        ...read('cinema_history').map(e => ({ ...e, kind: 'image' })),
    ].filter(e => e && typeof e.url === 'string' && e.url.startsWith('http'));
    items.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
    return items.slice(0, 7);
}

function artCard(i) {
    const card = document.createElement('div');
    card.className = `arc-card art-${i % 7}`;
    card.innerHTML = `<span class="arc-tag">${ART_MODELS[i % ART_MODELS.length]}</span>`;
    return card;
}

function mediaCard(item, i) {
    const card = document.createElement('div');
    card.className = 'arc-card';
    const media = document.createElement(item.kind === 'video' ? 'video' : 'img');
    media.src = item.url;
    if (item.kind === 'video') { media.muted = true; media.loop = true; media.autoplay = true; media.playsInline = true; }
    else { media.alt = item.prompt || ''; media.loading = 'lazy'; }
    // Kie result links expire after a while; fall back to placeholder art.
    media.onerror = () => card.replaceWith(artCard(i));
    card.appendChild(media);
    if (item.model) {
        const tag = document.createElement('span');
        tag.className = 'arc-tag';
        tag.textContent = String(item.model);
        card.appendChild(tag);
    }
    return card;
}

export function HomePage() {
    const page = document.createElement('div');
    page.className = 'home flex-1 w-full h-full overflow-y-auto overflow-x-hidden';

    // ── Hero ──────────────────────────────────────────────────────────────
    const hero = document.createElement('section');
    hero.className = 'home-hero';
    hero.innerHTML = `
        <div class="home-hero-top">
            <span class="mono-tag">[ AI image &amp; video studio ]</span>
        </div>
        <div class="home-hero-main">
            <h1 class="home-wordmark" aria-label="Vantage">vantage<sup class="home-mark serif-i">v</sup></h1>
        </div>
        <div class="home-hero-bottom">
            <p class="home-statement">
                <span class="dim">vantage</span> { turns one prompt into } <span class="dim">images, films and voices that feel real</span>
            </p>
            <div class="home-ctas">
                <button type="button" class="cta-generate" data-go="image">Start creating<span class="cta-arrow">↗</span></button>
                <button type="button" class="ghost-pill home-ghost" data-go="video">Make a video <span aria-hidden="true">→</span></button>
            </div>
        </div>
    `;
    const canvas = document.createElement('canvas');
    canvas.className = 'home-orb';
    canvas.setAttribute('aria-hidden', 'true');
    hero.prepend(canvas);
    page.appendChild(hero);
    createHalftoneOrb(canvas, hero);

    // ── Gallery ───────────────────────────────────────────────────────────
    const gallery = document.createElement('section');
    gallery.className = 'home-gallery';
    gallery.innerHTML = `
        <div class="home-gallery-head">
            <h2 class="mono-display">Create stunning images<br>with just a prompt</h2>
            <p class="lede">Your ideas, rendered by the newest models — Seedance 2.5, HappyWan, Kling 4.5, Nano Banana 3, Ideogram 4.6 and more.</p>
            <button type="button" class="ghost-pill home-ghost" data-go="image">Generate image <span aria-hidden="true">→</span></button>
        </div>
        <div class="arc-stage"><div class="arc-ring"></div><div class="arc-glow"></div></div>
        <div class="home-features">
            <div><h3>Lightning-fast uploads</h3><p>Big photos are shrunk before upload, with a live percentage.</p></div>
            <div><h3>References, labelled</h3><p>Tag @image1, @image2 and @video1 right in your prompt.</p></div>
            <div><h3>No surprise costs</h3><p>The exact credit price shows before every generation.</p></div>
        </div>
    `;
    const ring = gallery.querySelector('.arc-ring');
    const work = recentWork();
    const N = 7;
    for (let i = 0; i < N; i++) {
        const card = work[i] ? mediaCard(work[i], i) : artCard(i);
        card.style.setProperty('--i', String(i - (N - 1) / 2));
        ring.appendChild(card);
    }
    page.appendChild(gallery);

    // ── Studios as numbered rows ─────────────────────────────────────────
    const rows = document.createElement('section');
    rows.className = 'home-rows';
    const studios = [
        ['image', 'Image', 'Text-to-image and photo edits with GPT Image 2.6, Seedream 5.5, Nano Banana 3, Ideogram 4.6, Kling Image 4.0.'],
        ['video', 'Video', 'References, start & end frames, or edit your own clip — Seedance 2.5, HappyWan, Kling 4.5, Kling 4.0.'],
        ['lipsync', 'Lip Sync', 'Make a portrait talk, or match a video to new audio.'],
        ['cinema', 'Cinema Studio', 'Choose a camera, lens and focal length, then describe the shot.'],
        ['library', 'Library', 'Everything you have made, in one place.'],
    ];
    rows.innerHTML = `
        <div class="home-rows-head">
            <span class="eyebrow">Studios</span>
            <h2 class="display">Pick where to <span class="serif-i">start</span></h2>
        </div>
        ${studios.map(([p, name, desc], i) => `
            <button type="button" class="home-row" data-go="${p}">
                <span class="home-row-num">${String(i + 1).padStart(2, '0')}</span>
                <span class="home-row-name">${name}</span>
                <span class="home-row-desc">${desc}</span>
                <span class="home-row-arrow" aria-hidden="true">↗</span>
            </button>`).join('')}
        <footer class="home-foot"><span class="wordmark">vant<span class="serif-i">age</span></span><span class="mono-tag">powered by kie.ai</span></footer>
    `;
    page.appendChild(rows);

    page.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => go(b.dataset.go); });
    return page;
}
