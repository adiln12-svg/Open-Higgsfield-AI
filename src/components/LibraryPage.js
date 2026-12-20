// Vantage Library: every image and video you've generated, newest first,
// each labelled with the model that made it. Built from Vantage's own records
// on this computer (src/lib/library.js); in the Mac app a copy of each result
// is kept on the Mac, so items stay viewable after Kie.ai deletes its files.
import { getLibraryItems, hideItem, localCopies, saveCopy, canKeepCopies } from '../lib/library.js';
import { onLogsChange } from '../lib/logs.js';
import { fetchMedia, proxiedMediaUrl, whenOnScreen, SLOW_START_MS } from '../lib/mediaProxy.js';
import { setPrefill } from '../lib/chooseModel.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function dayLabel(iso) {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return 'Earlier';
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const that = new Date(d); that.setHours(0, 0, 0, 0);
    const diff = Math.round((today - that) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: diff < 7 ? 'long' : undefined, day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}
const timeOf = (iso) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''; };
const fullDate = (iso) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; };

function fileNameFor(item) {
    const ext = (/\.([a-z0-9]{2,5})(\?|$)/i.exec(item.local || item.url)?.[1] || (item.type === 'video' ? 'mp4' : 'png')).toLowerCase();
    const base = item.modelName.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'vantage';
    return `${base}-${String(item.id).replace(/[^a-z0-9]/gi, '').slice(-6)}.${ext}`;
}

async function download(item, btn) {
    const name = fileNameFor(item);
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
        const res = item.local ? await fetch(item.local) : await fetchMedia(item.url);
        if (!res.ok) throw new Error(String(res.status));
        const blobUrl = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = blobUrl; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
    } catch {
        window.open(proxiedMediaUrl(item.url, name), '_blank');
    } finally {
        btn.disabled = false; btn.textContent = label;
    }
}

// Shows an item's picture or video in `box`. Uses the copy on this Mac when
// there is one; otherwise tries to save a copy first, then Kie.ai's link.
function fillMedia(box, item, { full = false } = {}) {
    const gone = () => {
        box.innerHTML = `<div class="lib-gone"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><path d="M12 7v6M12 16.5v.5"/></svg>
            <span>No longer available</span><small>Kie.ai deleted this file before a copy was kept</small></div>`;
    };
    const show = (src) => {
        box.innerHTML = '';
        const el = document.createElement(item.type === 'video' ? 'video' : 'img');
        if (item.type === 'video') {
            el.muted = !full; el.playsInline = true; el.preload = 'metadata';
            if (full) { el.controls = true; el.autoplay = true; } else { el.loop = true; }
            el.src = full || src.startsWith('/') ? src : `${src}#t=0.1`;
        } else {
            el.src = src; el.alt = `${item.modelName} result`; el.loading = 'lazy'; el.decoding = 'async';
        }
        el.className = full ? 'lib-full-media' : 'lib-thumb-media';
        // A remote file that fails (or hasn't started after a few seconds) is
        // tried once more through the proxy; if that fails too, it's gone.
        el.dataset.mediaProxied = '1'; // handled here, not by the page-wide fallback
        let viaProxy = false;
        const retry = () => {
            if (viaProxy || !/^https?:/.test(src)) return gone();
            viaProxy = true;
            el.src = proxiedMediaUrl(src);
        };
        el.addEventListener('error', retry);
        // Timed from when it's on screen: pictures further down only load once scrolled to.
        if (/^https?:/.test(src)) whenOnScreen(el, () => setTimeout(() => {
            const started = el instanceof HTMLImageElement ? el.complete && el.naturalWidth > 0 : el.readyState > 0;
            if (el.isConnected && !viaProxy && !started) retry();
        }, SLOW_START_MS));
        box.appendChild(el);
    };
    if (item.local) return show(item.local);
    if (!canKeepCopies()) return show(item.url);
    box.innerHTML = '<div class="lib-gone"><div class="lib-spin"></div><span>Loading…</span></div>';
    saveCopy(item.url).then((local) => {
        if (!box.isConnected) return;
        if (local) { item.local = local; show(local); } else show(item.url);
    });
}

function openPreview(item, { onRemoved }) {
    const overlay = document.createElement('div');
    overlay.className = 'lib-preview';
    const details = [
        item.type === 'video' ? 'Video' : 'Image',
        fullDate(item.time),
        item.settings.aspect, item.settings.resolution, item.settings.duration,
        item.credits != null ? `${item.credits} credits` : '',
    ].filter(Boolean).map(esc).join(' · ');
    overlay.innerHTML = `
        <div class="lib-preview__top">
            <div class="min-w-0">
                <span class="lib-model-tag is-big">${esc(item.modelName)}</span>
                <p class="lib-preview__meta">${details}</p>
            </div>
            <button type="button" class="lib-preview__close" data-close title="Close (Esc)">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
        </div>
        <div class="lib-preview__media"></div>
        <div class="lib-preview__bottom">
            ${item.prompt ? `<p class="lib-preview__prompt">${esc(item.prompt)}</p>` : '<p class="lib-preview__prompt is-empty">No prompt was used.</p>'}
            <div class="lib-preview__actions">
                <button type="button" class="cta-generate" data-download>Download</button>
                ${item.prompt ? '<button type="button" class="ghost-pill" data-copy>Copy prompt</button>' : ''}
                ${/lip/i.test(item.kind) ? '' : '<button type="button" class="ghost-pill" data-reuse>Use this prompt</button>'}
                <button type="button" class="ghost-pill lib-danger" data-remove>Remove from library</button>
            </div>
        </div>`;
    document.body.appendChild(overlay);
    fillMedia(overlay.querySelector('.lib-preview__media'), item, { full: true });

    const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => { if (e.target === overlay || e.target.classList.contains('lib-preview__media')) close(); });
    overlay.querySelector('[data-close]').onclick = close;
    overlay.querySelector('[data-download]').onclick = (e) => download(item, e.currentTarget);
    const copyBtn = overlay.querySelector('[data-copy]');
    if (copyBtn) copyBtn.onclick = async () => {
        try { await navigator.clipboard.writeText(item.prompt); copyBtn.textContent = 'Copied'; } catch { copyBtn.textContent = 'Could not copy'; }
        setTimeout(() => { copyBtn.textContent = 'Copy prompt'; }, 1500);
    };
    const reuseBtn = overlay.querySelector('[data-reuse]');
    if (reuseBtn) reuseBtn.onclick = () => {
        // Cinema Studio pictures reopen in the Image studio (Cinema has no free prompt box).
        const studio = item.type === 'video' ? 'video' : 'image';
        setPrefill(studio, item.prompt, item.model);
        close();
        window.dispatchEvent(new CustomEvent('navigate', { detail: { page: studio } }));
    };
    overlay.querySelector('[data-remove]').onclick = async () => {
        if (!window.confirm('Remove this from your library? The copy saved on this Mac is deleted too. (Your Activity log keeps its record.)')) return;
        await hideItem(item.url);
        close();
        onRemoved(item);
    };
}

function card(item, open) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'lib-card';
    el.title = item.prompt || item.modelName;
    el.innerHTML = `
        <div class="lib-card__media"></div>
        ${item.type === 'video' ? `<span class="lib-card__kind"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>${esc(item.settings.duration || 'Video')}</span>` : ''}
        <div class="lib-card__info">
            <span class="lib-model-tag">${esc(item.modelName)}</span>
            ${item.prompt ? `<p class="lib-card__prompt">${esc(item.prompt)}</p>` : ''}
            <p class="lib-card__meta">${esc(timeOf(item.time))}${item.credits != null ? ` · ${esc(item.credits)} cr` : ''}</p>
        </div>`;
    const media = el.querySelector('.lib-card__media');
    // Load pictures as they scroll into view, not all at once.
    const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { io.disconnect(); fillMedia(media, item); }
    }, { rootMargin: '400px' });
    io.observe(el);
    if (item.type === 'video') {
        el.addEventListener('mouseenter', () => media.querySelector('video')?.play?.().catch(() => {}));
        el.addEventListener('mouseleave', () => { const v = media.querySelector('video'); if (v) { v.pause(); } });
    }
    el.onclick = () => open(item);
    return el;
}

export function LibraryPage() {
    const page = document.createElement('div');
    page.className = 'lib-page';
    page.innerHTML = `
        <div class="lib-head">
            <div>
                <h1 class="display text-white mb-2" style="font-size:clamp(40px,5vw,64px)">Your <span class="serif-i">library</span></h1>
                <p class="lede text-sm">Everything you've made in Vantage, newest first, labelled with the model that made it.</p>
            </div>
            <div class="lib-head__right">
                <span class="lib-count" data-count></span>
                ${canKeepCopies() ? '<button type="button" class="ghost-pill" data-folder title="Open the folder on this Mac where copies of your results are kept">Show files</button>' : ''}
            </div>
        </div>
        <div class="lib-toolbar">
            <div class="lib-chips" data-chips></div>
            <select class="lib-select" data-model aria-label="Filter by model"></select>
            <input class="lib-search" data-search type="search" placeholder="Search prompts and models" aria-label="Search">
        </div>
        <div data-body></div>`;
    const body = page.querySelector('[data-body]');
    const countEl = page.querySelector('[data-count]');
    const modelSel = page.querySelector('[data-model]');
    const search = page.querySelector('[data-search]');
    page.querySelector('[data-folder]')?.addEventListener('click', () => window.vantageDesktop?.openLibraryFolder?.());

    const state = { items: [], type: 'all', model: '', q: '' };

    const chips = page.querySelector('[data-chips]');
    const chipDefs = [['all', 'All'], ['image', 'Images'], ['video', 'Videos']];
    const paintChips = () => chips.querySelectorAll('button').forEach((b) => b.classList.toggle('is-on', b.dataset.k === state.type));
    chipDefs.forEach(([k, label]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'seg-tab'; b.dataset.k = k; b.textContent = label;
        b.onclick = () => { state.type = k; paintChips(); render(); };
        chips.appendChild(b);
    });
    paintChips();
    modelSel.onchange = () => { state.model = modelSel.value; render(); };
    let searchTimer;
    search.oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { state.q = search.value.trim().toLowerCase(); render(); }, 150); };

    const paintModels = () => {
        const counts = new Map();
        state.items.forEach((it) => counts.set(it.modelName, (counts.get(it.modelName) || 0) + 1));
        const names = [...counts.keys()].sort((a, b) => a.localeCompare(b));
        if (state.model && !counts.has(state.model)) state.model = '';
        modelSel.innerHTML = `<option value="">All models</option>` + names.map((n) => `<option value="${esc(n)}"${n === state.model ? ' selected' : ''}>${esc(n)} (${counts.get(n)})</option>`).join('');
    };

    const open = (item) => openPreview(item, {
        onRemoved: (gone) => { state.items = state.items.filter((it) => it.url !== gone.url); paintModels(); render(); },
    });

    const render = () => {
        const list = state.items.filter((it) => (state.type === 'all' || it.type === state.type)
            && (!state.model || it.modelName === state.model)
            && (!state.q || `${it.prompt} ${it.modelName}`.toLowerCase().includes(state.q)));
        countEl.textContent = `${list.length} ${list.length === 1 ? 'item' : 'items'}`;
        body.innerHTML = '';
        if (!list.length) {
            body.innerHTML = `<div class="lib-empty">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/></svg>
                <p>${state.items.length ? 'Nothing matches these filters.' : 'Nothing here yet. Everything you generate in the studios shows up here.'}</p>
            </div>`;
            return;
        }
        let day = null;
        let grid = null;
        for (const it of list) {
            const d = dayLabel(it.time);
            if (d !== day) {
                day = d;
                const h = document.createElement('h2');
                h.className = 'lib-day';
                h.textContent = d;
                body.appendChild(h);
                grid = document.createElement('div');
                grid.className = 'lib-grid';
                body.appendChild(grid);
            }
            grid.appendChild(card(it, open));
        }
    };

    const load = async () => {
        const [items, copies] = await Promise.all([getLibraryItems(), localCopies()]);
        items.forEach((it) => { if (copies[it.url]) it.local = copies[it.url]; });
        state.items = items;
        paintModels();
        render();
    };

    // New results appear while the page is open.
    let reloadTimer;
    const off = onLogsChange(() => {
        if (!page.isConnected) { off(); return; }
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(load, 800);
    });

    body.innerHTML = '<div class="lib-empty"><div class="lib-spin"></div></div>';
    load().catch((e) => {
        body.innerHTML = `<div class="lib-empty"><p>The library could not load: ${esc(e?.message || e)}</p></div>`;
    });
    return page;
}
