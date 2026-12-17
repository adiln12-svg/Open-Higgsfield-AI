// Quick updates: download only the files that changed.
//
// The release zip holds the whole app (~100 MB), but between versions only a
// few MB change (the app itself); the built-in browser engine stays the same.
// A zip file ends with a table of contents listing every file with its size
// and checksum (CRC-32). This reads just that table from GitHub (using HTTP
// range requests), compares it with the installed app, and fetches only the
// files that differ. The result is checked file by file against the table
// before it is used; anything unexpected and the caller falls back to the
// full download.
// original-fs: Electron's plain file access. The normal one treats .asar files
// (the app's own code archive) as folders, which breaks copying and replacing them.
const fs = (() => { try { return require('original-fs'); } catch { return require('fs'); } })();
const path = require('path');
const zlib = require('zlib');
const { net } = require('electron');

const TAIL_BYTES = 70000; // end-of-zip record plus room for a zip comment
const PARALLEL = 4;
const ROOT = 'Vantage.app/';

// One piece of the zip; retried a few times if the connection drops.
async function fetchRange(url, start, end) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await fetchRangeOnce(url, start, end);
        } catch (e) {
            if (e.fatal || attempt >= 4) throw e;
            await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
        }
    }
}

async function fetchRangeOnce(url, start, end) {
    const res = await net.fetch(url, { headers: { Range: `bytes=${start}-${end}` }, cache: 'no-store' });
    if (res.status !== 206) {
        try { await res.body?.cancel(); } catch { /* ignore */ }
        throw Object.assign(new Error(`partial downloads not available (${res.status})`), { fatal: true });
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length !== end - start + 1) throw new Error('piece arrived incomplete');
    return buf;
}

// Reads the zip's table of contents (central directory).
async function readEntries(url, zipSize) {
    const tailStart = Math.max(0, zipSize - TAIL_BYTES);
    const tail = await fetchRange(url, tailStart, zipSize - 1);
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
        if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('zip table of contents not found');
    const count = tail.readUInt16LE(eocd + 10);
    const cdSize = tail.readUInt32LE(eocd + 12);
    const cdOffset = tail.readUInt32LE(eocd + 16);
    if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) throw new Error('zip64 is not supported');
    const cd = cdOffset >= tailStart ? tail.subarray(cdOffset - tailStart, cdOffset - tailStart + cdSize) : await fetchRange(url, cdOffset, cdOffset + cdSize - 1);

    const entries = [];
    let p = 0;
    for (let n = 0; n < count; n++) {
        if (cd.readUInt32LE(p) !== 0x02014b50) throw new Error('zip table of contents is damaged');
        const nameLen = cd.readUInt16LE(p + 28);
        const extraLen = cd.readUInt16LE(p + 30);
        const commentLen = cd.readUInt16LE(p + 32);
        const name = cd.toString('utf8', p + 46, p + 46 + nameLen);
        const mode = cd.readUInt32LE(p + 38) >>> 16;
        entries.push({
            name,
            method: cd.readUInt16LE(p + 10),
            crc: cd.readUInt32LE(p + 16),
            compSize: cd.readUInt32LE(p + 20),
            size: cd.readUInt32LE(p + 24),
            offset: cd.readUInt32LE(p + 42),
            mode,
            isDir: name.endsWith('/'),
            isLink: (mode & 0o170000) === 0o120000,
        });
        p += 46 + nameLen + extraLen + commentLen;
    }
    // Every entry must sit inside Vantage.app, with no way to climb out of it.
    for (const e of entries) {
        if (!e.name.startsWith(ROOT) && e.name !== ROOT) throw new Error(`unexpected file in zip: ${e.name}`);
        if (e.name.split('/').some((part) => part === '..') || e.name.includes('\\')) throw new Error(`unsafe path in zip: ${e.name}`);
        e.rel = e.name.slice(ROOT.length).replace(/\/$/, '');
    }
    return entries;
}

// CRC-32 of a file, read in pieces so big files don't fill memory.
function crcFile(file) {
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(8 * 1024 * 1024);
    let crc = 0;
    try {
        for (;;) {
            const n = fs.readSync(fd, buf, 0, buf.length, null);
            if (!n) break;
            crc = zlib.crc32(buf.subarray(0, n), crc);
        }
    } finally { fs.closeSync(fd); }
    return crc;
}

// Does the file at `file` already match the zip entry?
function matches(file, e) {
    let st;
    try { st = fs.lstatSync(file); } catch { return false; }
    if (e.isLink) {
        if (!st.isSymbolicLink()) return false;
        const target = Buffer.from(fs.readlinkSync(file));
        return target.length === e.size && zlib.crc32(target) === e.crc;
    }
    if (!st.isFile() || st.size !== e.size) return false;
    return crcFile(file) === e.crc;
}

async function fetchEntry(url, e, zipSize) {
    // Local header (30 bytes + name + extra) then the data; the local extra
    // field can differ in length from the table's, so allow some slack.
    const slack = 1024;
    let buf = await fetchRange(url, e.offset, Math.min(zipSize - 1, e.offset + 30 + e.name.length + slack + e.compSize));
    if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error(`damaged entry ${e.name}`);
    const start = 30 + buf.readUInt16LE(26) + buf.readUInt16LE(28);
    if (buf.length < start + e.compSize) buf = await fetchRange(url, e.offset, Math.min(zipSize - 1, e.offset + start + e.compSize - 1));
    const raw = buf.subarray(start, start + e.compSize);
    let data;
    if (e.method === 0) data = raw;
    else if (e.method === 8) data = zlib.inflateRawSync(raw);
    else throw new Error(`unsupported compression in ${e.name}`);
    if (data.length !== e.size || zlib.crc32(data) !== e.crc) throw new Error(`checksum mismatch for ${e.name}`);
    return data;
}

function write(target, e, data) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.rmSync(target, { recursive: true, force: true });
    if (e.isLink) fs.symlinkSync(data.toString('utf8'), target);
    else {
        fs.writeFileSync(target, data);
        fs.chmodSync(target, (e.mode & 0o777) || 0o644);
    }
}

// Removes anything in the staged app that the new version no longer has.
function removeExtras(dir, keep, rel = '') {
    for (const name of fs.readdirSync(dir)) {
        const r = rel ? `${rel}/${name}` : name;
        const full = path.join(dir, name);
        if (!keep.has(r)) { fs.rmSync(full, { recursive: true, force: true }); continue; }
        const st = fs.lstatSync(full);
        if (st.isDirectory() && !st.isSymbolicLink()) removeExtras(full, keep, r);
    }
}

/**
 * Builds the new version of the app at `staged` (a copy of the installed app
 * made by the caller), downloading only what changed. Calls
 * onProgress(doneBytes, totalBytes). Returns the number of bytes downloaded.
 */
async function quickUpdate({ url, zipSize, staged, onProgress }) {
    const entries = await readEntries(url, zipSize);
    const files = entries.filter((e) => !e.isDir && e.rel);
    const changed = files.filter((e) => !matches(path.join(staged, e.rel), e));
    const total = changed.reduce((n, e) => n + e.compSize, 0);
    let done = 0;
    onProgress(0, total);

    const queue = changed.slice();
    async function worker() {
        while (queue.length) {
            const e = queue.shift();
            write(path.join(staged, e.rel), e, await fetchEntry(url, e, zipSize));
            done += e.compSize;
            onProgress(done, total);
        }
    }
    await Promise.all(Array.from({ length: PARALLEL }, worker));

    // Keep exactly what the new version contains (and the folders above it).
    const keep = new Set();
    for (const e of entries) {
        if (!e.rel) continue;
        const parts = e.rel.split('/');
        for (let i = 1; i <= parts.length; i++) keep.add(parts.slice(0, i).join('/'));
    }
    removeExtras(staged, keep);
    for (const e of entries) if (e.isDir && e.rel) fs.mkdirSync(path.join(staged, e.rel), { recursive: true });

    // Final check: every file of the new version is present and correct.
    const bad = files.find((e) => !matches(path.join(staged, e.rel), e));
    if (bad) throw new Error(`file did not check out: ${bad.rel}`);
    return { downloaded: total, changedFiles: changed.length, totalFiles: files.length };
}

module.exports = { quickUpdate };
