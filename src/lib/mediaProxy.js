// Some networks, DNS filters and ad blockers block kie.ai's result-file
// host (tempfile.aiquickdraw.com), so a finished image or video "can't be
// reached". When that happens, load it through this site's own
// /download-media edge function (netlify/edge-functions/media-download.js),
// which fetches the file server-side and streams it back.

const PROXY_PATH = '/download-media';
// How long a remote image or video may take to start before we switch to the
// proxy. Kie.ai's file host can be slow to start a big file without being
// blocked, so this is generous, and a slow start is not logged as a problem.
const DIRECT_TIMEOUT_MS = 15000;

function isRemote(url) {
    try {
        const u = new URL(url, window.location.href);
        return (u.protocol === 'https:' || u.protocol === 'http:') && u.origin !== window.location.origin;
    } catch {
        return false;
    }
}

const warnedHosts = new Set();
function noteBlocked(url) {
    let host = '';
    try { host = new URL(url, location.href).hostname; } catch { return; }
    if (warnedHosts.has(host)) return;
    warnedHosts.add(host);
    import('./logs.js').then(({ logError }) => logError({
        level: 'warning', source: 'Media',
        message: `Result files from ${host} didn't load directly, so Vantage fetched them another way.`,
        detail: { host, example: url },
    })).catch(() => {});
}

export function proxiedMediaUrl(url, name) {
    const params = new URLSearchParams({ url });
    if (name) params.set('name', name);
    return `${PROXY_PATH}?${params.toString()}`;
}

// Fetch a media file directly, falling back to the site proxy if the
// direct request fails (blocked host, network error or bad status).
export async function fetchMedia(url) {
    // A blocked host often never answers at all, so give up on the direct
    // request after a few seconds instead of waiting for the browser.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), DIRECT_TIMEOUT_MS);
    let failed = false;
    try {
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) return res;
    } catch { failed = !ctrl.signal.aborted; /* fall through to the proxy */ }
    clearTimeout(timer);
    if (!isRemote(url)) throw new Error('Could not load media');
    const res = await fetch(proxiedMediaUrl(url));
    // A network failure that the other route gets past is a blocked host.
    if (failed && res.ok) noteBlocked(url);
    if (!res.ok) {
        import('./logs.js').then(({ logError }) => logError({ source: 'Media', message: `Could not load a result file (${res.status})`, detail: { url } })).catch(() => {});
        throw new Error(`Could not load media (${res.status})`);
    }
    return res;
}

function switchToProxy(el, slowOnly = false) {
    if (el.dataset.mediaProxied) return;
    const src = el.getAttribute('src');
    if (!src || !isRemote(src)) return;
    el.dataset.mediaProxied = '1';
    // Only worth a note if the other route really works: an old result
    // Kie.ai has deleted fails both ways, and that isn't a blocked host.
    if (!slowOnly) {
        const target = el instanceof HTMLSourceElement ? el.parentElement : el;
        target?.addEventListener(target instanceof HTMLImageElement ? 'load' : 'loadeddata', () => noteBlocked(src), { once: true });
    }
    el.setAttribute('src', proxiedMediaUrl(src));
    if (el instanceof HTMLSourceElement) el.parentElement?.load?.();
    else if (el instanceof HTMLVideoElement) el.load?.();
}

const isMedia = (el) => el instanceof HTMLImageElement || el instanceof HTMLVideoElement || el instanceof HTMLSourceElement;
const started = (el) => {
    if (el instanceof HTMLImageElement) return el.complete && el.naturalWidth > 0;
    const v = el instanceof HTMLSourceElement ? el.parentElement : el;
    return !v || v.readyState > 0;
};

// Some networks never answer for a blocked host, so the browser waits a long
// time before reporting an error (blank squares meanwhile). Give each remote
// image/video a few seconds, then load it through the proxy instead.
// The timer only starts once the picture or video is on screen: pictures
// further down a page ("lazy") don't load until you scroll to them, and
// that is not a failed load.
const armTimer = (el, src) => setTimeout(() => {
    if (el.isConnected && el.getAttribute('src') === src && !started(el)) switchToProxy(el, true);
}, DIRECT_TIMEOUT_MS);
const pending = new WeakMap(); // on-screen box -> the media elements waiting on it
const onScreen = typeof IntersectionObserver === 'function' ? new IntersectionObserver((entries) => {
    for (const e of entries) {
        if (!e.isIntersecting) continue;
        onScreen.unobserve(e.target);
        for (const el of pending.get(e.target) || []) {
            const src = el.getAttribute('src');
            if (src && el.dataset.mediaWatched === src) armTimer(el, src);
        }
        pending.delete(e.target);
    }
}) : null;
/** Runs fn once el is on screen (straight away where that can't be checked). */
export function whenOnScreen(el, fn) {
    if (!onScreen) { fn(); return; }
    const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
    });
    io.observe(el);
}
export const SLOW_START_MS = DIRECT_TIMEOUT_MS;

function watch(el) {
    if (!isMedia(el) || el.dataset.mediaProxied || el.dataset.mediaWatched === el.getAttribute('src')) return;
    const src = el.getAttribute('src');
    if (!src || !isRemote(src)) return;
    el.dataset.mediaWatched = src;
    // <source> has no box of its own: wait for its video to be on screen.
    const box = el instanceof HTMLSourceElement ? el.parentElement : el;
    if (!onScreen || !box) { armTimer(el, src); return; }
    if (!pending.has(box)) pending.set(box, new Set());
    pending.get(box).add(el);
    onScreen.observe(box);
}

// Installed once for the whole app, so every studio benefits: any remote
// <img>/<video>/<source> that fails, or hasn't started after a few seconds,
// is retried once through the proxy.
export function installMediaFallback() {
    document.addEventListener('error', (event) => {
        if (isMedia(event.target)) switchToProxy(event.target);
    }, true);
    const scan = (node) => {
        if (!(node instanceof Element)) return;
        watch(node);
        node.querySelectorAll?.('img, video, source').forEach(watch);
    };
    new MutationObserver((records) => {
        for (const r of records) {
            if (r.type === 'attributes') watch(r.target);
            else r.addedNodes.forEach(scan);
        }
    }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
}
