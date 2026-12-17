// Some networks, DNS filters and ad blockers block kie.ai's result-file
// host (tempfile.aiquickdraw.com), so a finished image or video "can't be
// reached". When that happens, load it through this site's own
// /download-media edge function (netlify/edge-functions/media-download.js),
// which fetches the file server-side and streams it back.

const PROXY_PATH = '/download-media';
// How long a remote image or video may take to start before we switch to the proxy.
const DIRECT_TIMEOUT_MS = 6000;

function isRemote(url) {
    try {
        const u = new URL(url, window.location.href);
        return (u.protocol === 'https:' || u.protocol === 'http:') && u.origin !== window.location.origin;
    } catch {
        return false;
    }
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
    try {
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) return res;
    } catch { /* fall through to the proxy */ }
    clearTimeout(timer);
    if (!isRemote(url)) throw new Error('Could not load media');
    const res = await fetch(proxiedMediaUrl(url));
    if (!res.ok) throw new Error(`Could not load media (${res.status})`);
    return res;
}

function switchToProxy(el) {
    if (el.dataset.mediaProxied) return;
    const src = el.getAttribute('src');
    if (!src || !isRemote(src)) return;
    el.dataset.mediaProxied = '1';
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
function watch(el) {
    if (!isMedia(el) || el.dataset.mediaProxied || el.dataset.mediaWatched === el.getAttribute('src')) return;
    const src = el.getAttribute('src');
    if (!src || !isRemote(src)) return;
    el.dataset.mediaWatched = src;
    setTimeout(() => {
        if (el.isConnected && el.getAttribute('src') === src && !started(el)) switchToProxy(el);
    }, DIRECT_TIMEOUT_MS);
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
