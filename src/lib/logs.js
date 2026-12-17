// Vantage logs: an Activity log of every generation (like kie.ai's Logs page)
// and an Errors log of everything that went wrong, kept on this computer.
//
// Entries live in the browser's IndexedDB (no size squeeze from localStorage)
// and, in the Mac app, every change is also appended to plain files under
// ~/Library/Application Support/Vantage/logs/ so nothing is lost even if the
// app's storage is cleared. Never stores the Kie.ai API key.

const DB_NAME = 'vantage-logs';
const MAX_ENTRIES = 5000;
const MAX_FIELD = 20000;

const cache = { activity: [], errors: [] };
const listeners = new Set();
let dbPromise = null;
let loaded = null;

function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
        if (!('indexedDB' in window)) return resolve(null);
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('activity')) db.createObjectStore('activity', { keyPath: 'id' });
            if (!db.objectStoreNames.contains('errors')) db.createObjectStore('errors', { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
    });
    return dbPromise;
}

function load() {
    if (loaded) return loaded;
    loaded = openDb().then((db) => Promise.all(['activity', 'errors'].map((store) => new Promise((resolve) => {
        if (!db) return resolve();
        const req = db.transaction(store).objectStore(store).getAll();
        req.onsuccess = () => {
            // Entries written before loading finished are already in the cache; keep those.
            const seen = new Set(cache[store].map((e) => e.id));
            cache[store] = [...cache[store], ...(req.result || []).filter((e) => !seen.has(e.id))]
                .sort((a, b) => String(b.time).localeCompare(String(a.time)));
            resolve();
        };
        req.onerror = () => resolve();
    })))).then(() => notify());
    return loaded;
}

function persist(store, entry) {
    openDb().then((db) => {
        if (!db) return;
        try { db.transaction(store, 'readwrite').objectStore(store).put(entry); } catch { /* storage full or closed */ }
    });
}

function prune(store) {
    if (cache[store].length <= MAX_ENTRIES) return;
    const gone = cache[store].splice(MAX_ENTRIES);
    openDb().then((db) => {
        if (!db) return;
        const os = db.transaction(store, 'readwrite').objectStore(store);
        gone.forEach((e) => os.delete(e.id));
    });
}

function mirror(store, entry) {
    // Mac app: also append to the log files on disk.
    try { window.vantageDesktop?.writeLog?.(store, entry); } catch { /* not the Mac app */ }
}

function notify() { listeners.forEach((fn) => { try { fn(); } catch { /* ignore */ } }); }

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// Keep a copy of the request settings, minus anything secret or huge.
export function cleanInput(value) {
    try {
        const json = JSON.stringify(value, (k, v) => {
            if (/key|token|authorization|password/i.test(k)) return '[hidden]';
            if (typeof v === 'string' && v.startsWith('data:')) return `[inline file, ${v.length} chars]`;
            return v;
        });
        if (!json) return null;
        return json.length > MAX_FIELD ? { truncated: json.slice(0, MAX_FIELD) } : JSON.parse(json);
    } catch {
        return null;
    }
}

const clip = (s, n = MAX_FIELD) => (s == null ? s : String(s).slice(0, n));

/* ── Activity ──────────────────────────────────────────────────────────── */

/** Starts an activity entry for a generation; returns its id. */
export function startActivity({ kind, model, input, prompt }) {
    const entry = {
        id: newId(),
        time: new Date().toISOString(),
        kind: kind || 'Generation',
        model: model || '',
        prompt: clip(prompt ?? input?.prompt ?? '', 4000),
        input: cleanInput(input),
        status: 'submitting',
        taskId: '',
        results: [],
        credits: null,
        seconds: null,
        error: '',
    };
    cache.activity.unshift(entry);
    prune('activity');
    persist('activity', entry);
    mirror('activity', entry);
    notify();
    load();
    return entry.id;
}

/** Updates an activity entry (status, taskId, results, credits, error...). */
export function updateActivity(id, patch) {
    const entry = cache.activity.find((e) => e.id === id);
    if (!entry) return;
    Object.assign(entry, patch, { updated: new Date().toISOString() });
    if (patch.status === 'success' || patch.status === 'failed') {
        entry.seconds = entry.seconds ?? Math.round((Date.now() - new Date(entry.time).getTime()) / 1000);
    }
    persist('activity', entry);
    mirror('activity', entry);
    notify();
}

export function findActivityByTask(taskId) {
    return cache.activity.find((e) => e.taskId && e.taskId === taskId)?.id || null;
}

/* ── Errors ────────────────────────────────────────────────────────────── */

let lastError = { key: '', at: 0 };

/**
 * Records an error. level: 'error' | 'warning'. source: where it happened
 * ("Generation", "Upload", "App", ...). detail: anything that helps fix it.
 */
export function logError({ source = 'App', message, detail = null, level = 'error', context = null, fromMac = false }) {
    const text = clip(message || 'Unknown error', 4000);
    const key = `${source}|${text}`;
    if (key === lastError.key && Date.now() - lastError.at < 3000) return; // same error twice in a row
    lastError = { key, at: Date.now() };
    const entry = {
        id: newId(),
        time: new Date().toISOString(),
        level,
        source,
        message: text,
        detail: cleanInput(detail),
        context: cleanInput(context),
        page: location.pathname,
        version: window.vantageDesktop?.version || '',
    };
    cache.errors.unshift(entry);
    prune('errors');
    persist('errors', entry);
    if (!fromMac) mirror('errors', entry); // the Mac app already wrote its own errors to disk
    notify();
    load();
}

/* ── Reading, export, clearing ─────────────────────────────────────────── */

export async function getLogs() {
    await load();
    return { activity: cache.activity.slice(), errors: cache.errors.slice() };
}

export function onLogsChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export async function clearLogs(store) {
    await load();
    cache[store] = [];
    const db = await openDb();
    if (db) db.transaction(store, 'readwrite').objectStore(store).clear();
    notify();
}

/** Catches anything that goes wrong anywhere in the page. */
export function installErrorCapture() {
    load();
    window.addEventListener('error', (e) => {
        // A picture or video that failed to load is handled by the media fallback.
        if (e.target && e.target !== window && /^(IMG|VIDEO|SOURCE|AUDIO)$/.test(e.target.tagName || '')) return;
        logError({ source: 'App', message: e.message || 'Script error', detail: { file: e.filename, line: e.lineno, column: e.colno, stack: e.error?.stack } });
    }, true);
    window.addEventListener('unhandledrejection', (e) => {
        const r = e.reason;
        logError({ source: 'App', message: r?.message || String(r), detail: { stack: r?.stack } });
    });
    // Mac app: errors from the app itself (updates, downloads) arrive here too.
    window.vantageDesktop?.onMainError?.((err) => logError({ ...err, source: err.source || 'Mac app', fromMac: true }));
}
