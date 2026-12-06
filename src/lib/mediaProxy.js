// Some networks, DNS filters and ad blockers block kie.ai's result-file
// host (tempfile.aiquickdraw.com), so a finished image or video "can't be
// reached". When that happens, load it through this site's own
// /download-media edge function (netlify/edge-functions/media-download.js),
// which fetches the file server-side and streams it back.

const PROXY_PATH = '/download-media';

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
    try {
        const res = await fetch(url);
        if (res.ok) return res;
    } catch { /* fall through to the proxy */ }
    if (!isRemote(url)) throw new Error('Could not load media');
    const res = await fetch(proxiedMediaUrl(url));
    if (!res.ok) throw new Error(`Could not load media (${res.status})`);
    return res;
}

// Retry any <img>/<video>/<source> that fails to load through the proxy,
// once. Installed once for the whole app, so every studio benefits.
export function installMediaFallback() {
    document.addEventListener('error', (event) => {
        const el = event.target;
        if (!(el instanceof HTMLImageElement || el instanceof HTMLVideoElement || el instanceof HTMLSourceElement)) return;
        if (el.dataset.mediaProxied) return;
        const src = el.getAttribute('src');
        if (!src || !isRemote(src)) return;
        el.dataset.mediaProxied = '1';
        el.setAttribute('src', proxiedMediaUrl(src));
        if (el instanceof HTMLSourceElement) el.parentElement?.load?.();
    }, true);
}
