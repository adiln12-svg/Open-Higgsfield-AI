// Library copies for the Mac app, in ~/Library/Application Support/Vantage/library/.
//
// Kie.ai only keeps result files for a limited time, so every finished image
// and video is also saved here. The Library page shows these copies (served
// at app://vantage/library-file/<name>), so your work stays viewable after
// Kie.ai deletes its own copy.
const { app, ipcMain, shell, net } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Readable } = require('stream');

const STALL_MS = 30000;
const MAX_BYTES = 4 * 1024 * 1024 * 1024;
const PARALLEL = 2;
const FILE_RE = /^[a-f0-9]{32}\.[a-z0-9]{2,5}$/;

const dir = () => path.join(app.getPath('userData'), 'library');
const indexFile = () => path.join(dir(), 'index.json');
let index = null;
let reportError = () => {};

function loadIndex() {
    if (index) return index;
    try { index = JSON.parse(fs.readFileSync(indexFile(), 'utf8')) || {}; } catch { index = {}; }
    // Forget entries whose file has gone.
    for (const [url, v] of Object.entries(index)) {
        if (!v?.file || !fs.existsSync(path.join(dir(), v.file))) delete index[url];
    }
    return index;
}

function saveIndex() {
    try {
        fs.mkdirSync(dir(), { recursive: true });
        const tmp = indexFile() + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(index));
        fs.renameSync(tmp, indexFile());
    } catch (e) { reportError('Library', `Could not save the library list: ${e.message}`); }
}

// Only public web files, never this computer or the local network.
function allowedUrl(raw) {
    let u;
    try { u = new URL(String(raw)); } catch { return null; }
    const host = u.hostname.toLowerCase();
    const isPrivate = host === 'localhost' || host.endsWith('.local') || /^(127|0|10)\./.test(host)
        || /^169\.254\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host.includes(':');
    if (u.protocol !== 'https:' || isPrivate) return null;
    return u;
}

const EXT_BY_TYPE = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' };
function extFor(url, type) {
    const fromType = EXT_BY_TYPE[String(type || '').split(';')[0].trim().toLowerCase()];
    if (fromType) return fromType;
    const m = /\.([a-z0-9]{2,5})$/i.exec(url.pathname);
    return m ? m[1].toLowerCase() : 'bin';
}

async function download(url) {
    const ctl = new AbortController();
    let timer;
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), STALL_MS); };
    arm();
    const tmp = path.join(dir(), `.partial-${crypto.randomUUID()}`);
    try {
        const res = await net.fetch(url.toString(), { signal: ctl.signal, headers: { 'User-Agent': 'Vantage-Desktop/1.0' } });
        if (!res.ok || !res.body) throw new Error(`the file could not be fetched (${res.status})`);
        const name = `${crypto.createHash('md5').update(url.toString()).digest('hex')}.${extFor(url, res.headers.get('content-type'))}`;
        fs.mkdirSync(dir(), { recursive: true });
        const out = fs.createWriteStream(tmp);
        let got = 0;
        const reader = res.body.getReader();
        for (;;) {
            arm();
            const { done, value } = await reader.read();
            if (done) break;
            got += value.length;
            if (got > MAX_BYTES) throw new Error('the file is too large');
            if (!out.write(value)) await new Promise((r) => out.once('drain', r));
        }
        await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
        if (!got) throw new Error('the file was empty');
        fs.renameSync(tmp, path.join(dir(), name));
        return { file: name, size: got };
    } catch (e) {
        throw ctl.signal.aborted ? new Error('the connection stalled') : e;
    } finally {
        clearTimeout(timer);
        fs.rmSync(tmp, { force: true });
    }
}

// A few saves at a time; asking twice for the same file waits for the first.
const inFlight = new Map();
let active = 0;
const waiting = [];
async function limited(fn) {
    if (active >= PARALLEL) await new Promise((r) => waiting.push(r));
    active++;
    try { return await fn(); } finally { active--; waiting.shift()?.(); }
}

function save(raw) {
    const url = allowedUrl(raw);
    if (!url) return Promise.resolve(null);
    const key = url.toString();
    const known = loadIndex()[key];
    if (known) return Promise.resolve(known.file);
    if (inFlight.has(key)) return inFlight.get(key);
    const job = limited(() => download(url))
        .then(({ file, size }) => {
            loadIndex()[key] = { file, size, saved: new Date().toISOString() };
            saveIndex();
            return file;
        })
        .catch((e) => {
            // A file Kie.ai has already deleted can't be saved; that's expected for old items.
            if (!/\((403|404|410)\)/.test(e.message)) reportError('Library', `Could not keep a copy of a result: ${e.message}`, { url: key }, 'warning');
            return null;
        })
        .finally(() => inFlight.delete(key));
    inFlight.set(key, job);
    return job;
}

function remove(raw) {
    const key = String(raw || '');
    const entry = loadIndex()[key];
    if (!entry) return false;
    if (FILE_RE.test(entry.file)) fs.rmSync(path.join(dir(), entry.file), { force: true });
    delete index[key];
    saveIndex();
    return true;
}

/** Serves a saved copy to the page, with support for seeking in videos. */
function serveLibraryFile(name, request) {
    if (!FILE_RE.test(name)) return new Response('Not found', { status: 404 });
    const file = path.join(dir(), name);
    let size;
    try { size = fs.statSync(file).size; } catch { return new Response('Not found', { status: 404 }); }
    const type = Object.entries(EXT_BY_TYPE).find(([, ext]) => name.endsWith('.' + ext))?.[0] || 'application/octet-stream';
    const m = /bytes=(\d*)-(\d*)/.exec(request.headers.get('range') || '');
    if (m && (m[1] || m[2])) {
        let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
        let end = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
        if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
        return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), {
            status: 206,
            headers: { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes' },
        });
    }
    return new Response(Readable.toWeb(fs.createReadStream(file)), {
        status: 200,
        headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' },
    });
}

function setupLibrary({ origin, report }) {
    if (report) reportError = report;
    const fromApp = (event) => String(event.senderFrame?.url || '').startsWith(origin + '/');
    ipcMain.handle('library:save', (event, url) => (fromApp(event) ? save(url) : null));
    ipcMain.handle('library:index', (event) => {
        if (!fromApp(event)) return {};
        return Object.fromEntries(Object.entries(loadIndex()).map(([url, v]) => [url, v.file]));
    });
    ipcMain.handle('library:remove', (event, url) => (fromApp(event) ? remove(url) : false));
    ipcMain.handle('library:open-folder', (event) => {
        if (!fromApp(event)) return;
        fs.mkdirSync(dir(), { recursive: true });
        return shell.openPath(dir());
    });
}

module.exports = { setupLibrary, serveLibraryFile };
