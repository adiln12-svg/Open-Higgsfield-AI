// Your library: every image and video you've generated in Vantage.
//
// Built from what Vantage already records on this computer: the Activity log
// (every generation, with its model, prompt, settings and cost) plus each
// studio's own history. In the Mac app, a copy of every result is also kept
// on the Mac (see electron/library.cjs), because Kie.ai deletes its own files
// after a while.
import { getLogs } from './logs.js';
import { t2iModels, i2iModels, t2vModels, i2vModels, refModels, v2vModels, lipsyncModels } from './models.js';

const HIDDEN_KEY = 'library_hidden';
const HISTORIES = [
    { key: 'kie_history', studio: 'Image' },
    { key: 'video_history', studio: 'Video' },
    { key: 'cinema_history', studio: 'Cinema Studio' },
    { key: 'lipsync_history', studio: 'Lip Sync' },
];

/* ── Model names ───────────────────────────────────────────────────────── */

let names = null;
function nameMap() {
    if (names) return names;
    names = new Map();
    const add = (id, name) => { if (id && name && !names.has(id)) names.set(id, name); };
    // Exact menu entries first, so their own names win.
    const all = [t2iModels, i2iModels, t2vModels, i2vModels, refModels, v2vModels, lipsyncModels].flat();
    all.forEach((m) => add(m.id, m.name || m.label));
    // Then the names kie.ai knows them by (e.g. the image-to-video version of a video model).
    [t2iModels, i2iModels, t2vModels, i2vModels, refModels, lipsyncModels].flat().forEach((m) => {
        const n = m.name || m.label;
        [m.slug, m.kieModel, m.imageModel, m.refs?.kieModel].forEach((id) => add(id, n));
    });
    v2vModels.forEach((m) => add(m.kieModel, m.name || m.label));
    add('nano-banana-pro', 'Nano Banana Pro');
    return names;
}

/** A readable model name for a model id, e.g. "Kling 4.5 Preview". */
export function modelName(id) {
    if (!id) return 'Unknown model';
    const known = nameMap().get(id);
    if (known) return known;
    // Unknown (an older or removed model): tidy up the id itself.
    return String(id).replace(/^[^/]+\//, (vendor) => (/(bytedance|google|openai|ideogram)\//i.test(vendor) ? '' : vendor))
        .replace(/[/_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}

/* ── Items ─────────────────────────────────────────────────────────────── */

const VIDEO_EXT = /\.(mp4|mov|webm|m4v)(\?|#|$)/i;
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|avif)(\?|#|$)/i;
function typeOf(url, hint) {
    if (VIDEO_EXT.test(url)) return 'video';
    if (IMAGE_EXT.test(url)) return 'image';
    return /video|lip|talk/i.test(hint || '') ? 'video' : 'image';
}

function readHistory(key) {
    try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

export function hiddenSet() {
    try { return new Set(JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]')); } catch { return new Set(); }
}

function settingsFrom(input) {
    const i = input || {};
    const out = {};
    const ar = i.aspect_ratio || i.aspectRatio || i.image_size;
    if (ar) out.aspect = typeof ar === 'object' ? `${ar.width}×${ar.height}` : String(ar);
    const res = i.resolution || i.quality;
    if (res) out.resolution = String(res);
    if (i.duration) out.duration = `${String(i.duration).replace(/s$/, '')}s`;
    return out;
}

/** Every generation, newest first. Each: { id, url, type, model, modelName, prompt, time, credits, kind, settings }. */
export async function getLibraryItems() {
    const { activity } = await getLogs();
    const byUrl = new Map();

    for (const e of activity) {
        if (e.status !== 'success' || !Array.isArray(e.results)) continue;
        e.results.forEach((url, n) => {
            if (!url || byUrl.has(url)) return;
            const kindNote = /video to video/i.test(e.kind) ? 'Video to video' : '';
            byUrl.set(url, {
                id: `${e.id}-${n}`,
                url,
                type: typeOf(url, e.kind),
                model: e.model,
                modelName: modelName(e.model) + (kindNote && !/·/.test(modelName(e.model)) ? ` · ${kindNote}` : ''),
                prompt: e.prompt || '',
                time: e.updated || e.time,
                credits: Number.isFinite(e.credits) ? e.credits : null,
                kind: e.kind || '',
                taskId: e.taskId || '',
                settings: settingsFrom(e.input?.input || e.input),
            });
        });
    }

    // Studio histories: older items made before the Activity log existed, and
    // the exact menu entry you picked (more precise than the log's model name).
    for (const { key, studio } of HISTORIES) {
        for (const h of readHistory(key)) {
            const url = h.url || h.videoUrl || h.imageUrl;
            if (!url || typeof url !== 'string' || url.startsWith('data:') || url.startsWith('blob:')) continue;
            const existing = byUrl.get(url);
            const name = h.model ? modelName(h.model) : '';
            if (existing) {
                if (h.model && nameMap().has(h.model)) { existing.model = h.model; existing.modelName = name; }
                if (!existing.prompt && h.prompt) existing.prompt = h.prompt;
                continue;
            }
            byUrl.set(url, {
                id: `h-${key}-${h.id || url}`,
                url,
                type: typeOf(url, studio),
                model: h.model || '',
                modelName: h.model ? name : (studio === 'Cinema Studio' ? 'Nano Banana Pro' : 'Unknown model'),
                prompt: h.prompt || '',
                time: h.timestamp || h.time || '',
                credits: null,
                kind: studio,
                taskId: '',
                settings: { ...(h.aspect_ratio ? { aspect: h.aspect_ratio } : {}), ...(h.duration ? { duration: `${h.duration}s` } : {}) },
            });
        }
    }

    const hidden = hiddenSet();
    return [...byUrl.values()]
        .filter((it) => !hidden.has(it.url))
        .sort((a, b) => String(b.time).localeCompare(String(a.time)));
}

/** Removes an item from the library (and its copy on the Mac). The Activity log keeps its record. */
export async function hideItem(url) {
    const hidden = hiddenSet();
    hidden.add(url);
    localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden]));
    try { await window.vantageDesktop?.removeFromLibrary?.(url); } catch { /* not the Mac app */ }
}

/* ── Copies on the Mac ─────────────────────────────────────────────────── */

const isDesktop = () => Boolean(window.vantageDesktop?.saveToLibrary);

/** Mac app: keep a copy of new results (called when a generation finishes). */
export function keepCopies(urls) {
    if (!isDesktop()) return;
    (urls || []).forEach((u) => { if (typeof u === 'string' && u.startsWith('https://')) window.vantageDesktop.saveToLibrary(u).catch(() => {}); });
}

/** Mac app: which results already have a copy on this Mac ({ url: localUrl }). */
export async function localCopies() {
    if (!isDesktop()) return {};
    try {
        const index = await window.vantageDesktop.libraryIndex();
        return Object.fromEntries(Object.entries(index || {}).map(([url, file]) => [url, `/library-file/${file}`]));
    } catch { return {}; }
}

/** Mac app: try to save a copy of one result now; returns its local address or null. */
export async function saveCopy(url) {
    if (!isDesktop()) return null;
    try { const file = await window.vantageDesktop.saveToLibrary(url); return file ? `/library-file/${file}` : null; } catch { return null; }
}

export const canKeepCopies = isDesktop;
