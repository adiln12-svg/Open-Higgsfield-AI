import { getKieKey } from './guest.js';
// Credit costs, your Kie.ai balance, and what a finished job really cost.
//
// Kie.ai has no "quote" API, so estimates come from the prices on each model's
// kie.ai page (checked Dec 2026). The real amount charged is shown after each
// job, straight from Kie.ai (creditsConsumed), so any gap is visible.

// Prices from kie.ai's own price list (api.kie.ai/client/v1/model-pricing,
// fetched 10 Dec 2026), for every model on this site.

// Video: credits per second. out = no reference video; outV / inV = with a
// reference video (new video seconds / your uploaded video's seconds).
const VIDEO = {
    // Seedance 2.5: with a video, (your video + new video) seconds at the lower rate
    seedance:      { '480p': { out: 28, outV: 17, inV: 17 }, '720p': { out: 63, outV: 38, inV: 38 }, '1080p': { out: 158, outV: 95, inV: 95 }, '4k': { out: 251, outV: 155, inV: 155 } },
    seedanceFlash: { '480p': { out: 18.5, outV: 11.5, inV: 11.5 }, '720p': { out: 41, outV: 25.5, inV: 25.5 } },
    // HappyWan: your video's seconds are billed at the same rate as new seconds
    happywan:      { '480p': { out: 10, outV: 10, inV: 10 }, '720p': { out: 20, outV: 20, inV: 20 }, '1080p': { out: 40, outV: 40, inV: 40 } },
    happywanPrime: { '480p': { out: 13.6, outV: 13.6, inV: 8.16 }, '720p': { out: 28, outV: 28, inV: 16.8 }, '1080p': { out: 56, outV: 56, inV: 33.6 } },
    // Kling 4.0: with a video, rate × (new × 2) or rate × (yours + new), whichever is more
    kling:         { '720p': { out: 28.5, outV: 17 }, '1080p': { out: 42.5, outV: 25.5 }, '4k': { out: 99, outV: 59 } },
    klingFlash:    { '720p': { out: 17, outV: 11.3 } },
    // Kling 4.5 Preview (text or start frame; no reference video)
    kling45:       { '480p': { out: 8.8 }, '1080p': { out: 35.4 } },
    // Muse Video 2.0: 6 credits per second of new video (720p only)
    muse:          { '720p': { out: 6, outV: 6, inV: 0 } },
};

// Images: credits per image by size, plus a charge per uploaded image where kie.ai has one.
const IMAGE = {
    'seedream/5-5-text-to-image': { sizes: { '1k': 3.6, '1.5k': 3.6, '2k': 6.3, '3k': 14.2 } },
    'seedream/5-5-image-to-image': { sizes: { '1k': 3.6, '1.5k': 3.6, '2k': 6.3, '3k': 14.2 }, perInput: 1.44 },
    'nano-banana-3': { sizes: { '1k': 4, '2k': 6, '4k': 9, '8k': 18 } },
    'kling-4-0/image': { sizes: { '2k': 11.3, '4k': 17, '8k': 28.3 }, perInput: 0.5 },
    // Ideogram 4.6: up to 2048×2048 is the 2K price, bigger is 4K
    'ideogram/v4-6-dev-text-to-image': { sizes: { '2k': 5, '4k': 10 } },
    'ideogram/v4-6-dev-edit': { sizes: { '2k': 5, '4k': 10 } },
    'gpt-image-2-6/economy-text-to-image': { flat: 5 },
    'gpt-image-2-6/economy-image-to-image': { flat: 5 },
};
// Priced by how much work the image takes (tokens), so no fixed price exists.
const TOKEN_PRICED = ['gpt-image-2-6/flare', 'gpt-image-2-6/sunburst'];

const familyOf = (id = '') => {
    if (id.startsWith('bytedance/seedance-2-5-flash')) return 'seedanceFlash';
    if (id.startsWith('bytedance/seedance-2-5')) return 'seedance';
    if (id.startsWith('happywan/video-prime')) return 'happywanPrime';
    if (id.startsWith('happywan/')) return 'happywan';
    if (id.startsWith('kling-4.5-preview/')) return 'kling45';
    if (id.startsWith('kling-4.0/flash')) return 'klingFlash';
    if (id.startsWith('kling-4.0/')) return 'kling';
    if (id.startsWith('muse/')) return 'muse';
    return null;
};

const fmt = (n) => (Math.round(n * 100) / 100).toString();

/**
 * kieModel: the model name sent to kie.ai. task: 'edit' | 'extend' | 'reference' | 'kling' | undefined.
 * outSeconds: chosen length. inSeconds: length of the uploaded reference video (0 if none).
 */
export function estimateVideo({ kieModel, resolution, outSeconds, inSeconds = 0, task }) {
    const fam = familyOf(kieModel);
    if (!fam) return null;
    const r = VIDEO[fam][String(resolution || '').toLowerCase()];
    if (!r) return null;
    const withVideo = inSeconds > 0;
    // An edit makes a video as long as the one you uploaded.
    const out = task === 'edit' ? inSeconds : Number(outSeconds) || 0;
    if (!out) return null;
    if (!withVideo) {
        return { credits: r.out * out, detail: `${fmt(r.out)} credits/sec × ${fmt(out)}s` };
    }
    if (fam === 'kling' || fam === 'klingFlash') {
        const secs = Math.max(out * 2, inSeconds + out);
        return { credits: r.outV * secs, detail: `${fmt(r.outV)} credits/sec × ${fmt(secs)}s (Kling bills your ${fmt(inSeconds)}s video + ${fmt(out)}s new, at least 2 × new)` };
    }
    const credits = r.inV * inSeconds + r.outV * out;
    let detail = r.inV === r.outV
        ? `${fmt(r.outV)} credits/sec × ${fmt(inSeconds + out)}s (your ${fmt(inSeconds)}s video + ${fmt(out)}s new)`
        : `your ${fmt(inSeconds)}s video × ${fmt(r.inV)} + ${fmt(out)}s new × ${fmt(r.outV)} credits/sec`;
    // For an edit the model picks the length, so Kie.ai can refuse to start
    // unless your balance covers a longer result than this estimate.
    if (task === 'edit') detail += ' — estimate: for edits the model picks the length, so Kie.ai may want more credits available before it starts';
    return { credits, detail };
}

/** model: the image model id. size: chosen size label. inputCount: uploaded images. */
export function estimateImage({ kieModel, size, inputCount = 0 }) {
    const id = kieModel || '';
    if (TOKEN_PRICED.some(p => id.startsWith(p))) {
        return { unknown: "GPT Image 2.6 Flare/Sunburst have no fixed price (Kie.ai charges by how complex the image is) — the exact cost shows after it finishes. GPT Image 2.6 Economy costs a fixed 5 credits." };
    }
    const p = IMAGE[id];
    if (!p) return null;
    const base = p.flat ?? p.sizes?.[String(size || '').toLowerCase()];
    if (base == null) return null;
    const extra = (p.perInput || 0) * inputCount;
    const detail = extra ? `${fmt(base)} per image + ${inputCount} uploaded × ${fmt(p.perInput)}` : 'per image';
    return { credits: base + extra, detail };
}

// ── Balance ─────────────────────────────────────────────────────────────────
let balance = null;
let balancePromise = null;
const listeners = new Set();

export function onBalance(fn) { listeners.add(fn); if (balance != null) fn(balance); return () => listeners.delete(fn); }
export function getCachedBalance() { return balance; }

export function refreshBalance() {
    const key = getKieKey();
    if (!key) return Promise.resolve(null);
    if (balancePromise) return balancePromise;
    balancePromise = fetch('https://api.kie.ai/api/v1/chat/credit', { headers: { Authorization: `Bearer ${key}` } })
        .then(r => r.json())
        .then(j => {
            const v = typeof j?.data === 'number' ? j.data : Number(j?.data?.credits ?? j?.data?.balance);
            if (j?.code === 200 && Number.isFinite(v)) { balance = v; listeners.forEach(fn => fn(v)); }
            return balance;
        })
        .catch(() => balance)
        .finally(() => { balancePromise = null; });
    return balancePromise;
}

/** Credits kie.ai actually charged for a finished job (null if not reported). */
export function creditsUsed(result) {
    const v = Number(result?.creditsConsumed ?? result?.data?.creditsConsumed);
    return Number.isFinite(v) ? v : null;
}

/** Reads a video file's length in seconds (null if the browser can't tell). */
export function videoSeconds(file) {
    return new Promise((resolve) => {
        try {
            const v = document.createElement('video');
            const url = URL.createObjectURL(file);
            v.preload = 'metadata';
            v.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(Number.isFinite(v.duration) ? v.duration : null); };
            v.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
            v.src = url;
        } catch { resolve(null); }
    });
}

/**
 * A small line under the prompt bar: "Cost: 140 credits · Balance: 618 · Last generation used 140".
 * compute() returns the estimate object or null, called whenever something may have changed.
 */
export function createCostLine(compute) {
    const el = document.createElement('div');
    el.className = 'flex flex-wrap items-center gap-x-3 gap-y-1 px-3 text-[11px] text-muted';
    el.id = 'cost-line';
    let lastUsed = null;
    const render = () => {
        let est = null;
        try { est = compute(); } catch { est = null; }
        const parts = [];
        if (est?.credits != null) {
            const over = balance != null && est.credits > balance;
            parts.push(`<span class="${over ? 'text-red-400 font-bold' : 'text-white font-bold'}" title="${est.detail || ''}">Cost: ${fmt(est.credits)} credits${over ? ' — more than your balance' : ''}</span>`);
            if (est.detail) parts.push(`<span>(${est.detail})</span>`);
        } else if (est?.unknown) {
            parts.push(`<span>${est.unknown}</span>`);
        } else {
            parts.push(`<span>Cost: shown once you pick your settings</span>`);
        }
        if (balance != null) parts.push(`<span>Balance: <span class="text-white font-bold">${Math.floor(balance)}</span> credits</span>`);
        if (lastUsed != null) parts.push(`<span>Last generation used <span class="text-white font-bold">${fmt(lastUsed)}</span> credits</span>`);
        const html = parts.join('<span class="opacity-30">·</span>');
        if (html !== el.innerHTML) el.innerHTML = html;
    };
    onBalance(render);
    refreshBalance();
    // Re-check twice a second so any change (model, size, length, uploads) shows at once.
    let seen = false;
    const timer = setInterval(() => {
        if (el.isConnected) { seen = true; render(); }
        else if (seen) clearInterval(timer);
    }, 500);
    // Shown under a finished image/video: what it really cost, and what's left.
    const badge = document.createElement('div');
    badge.className = 'w-full text-center text-[11px] text-muted mt-3';
    const renderBadge = () => {
        const bits = [];
        if (lastUsed != null) bits.push(`This generation used <span class="text-white font-bold">${fmt(lastUsed)}</span> credits`);
        if (balance != null) bits.push(`Balance: <span class="text-white font-bold">${Math.floor(balance)}</span> credits`);
        badge.innerHTML = bits.join(' · ');
    };
    onBalance(renderBadge);
    return {
        el,
        badge,
        update: render,
        setUsed(n) { lastUsed = n; render(); renderBadge(); refreshBalance(); },
    };
}
