// Moodboards: named sets of pictures (plus optional style notes) that you can
// attach to a generation as a reference for its look and feel.
//
// The pictures themselves are kept on this computer (IndexedDB), because files
// uploaded to Kie.ai are deleted after a few days. When a moodboard is used,
// each picture is uploaded to Kie.ai again if its last upload is too old.
import { kie } from './kie.js';
import { shrinkImage } from './shrinkImage.js';

const DB_NAME = 'vantage-moodboards';
const STORE = 'boards';
export const MAX_BOARD_IMAGES = 30;
const UPLOAD_FRESH_MS = 48 * 60 * 60 * 1000; // Kie.ai keeps uploads ~3 days; re-upload after 2
const THUMB_PX = 360;

let dbPromise = null;
const listeners = new Set();
const thumbUrls = new Map(); // image id -> object URL for its thumbnail

function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' }); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Moodboard storage is not available'));
    });
    return dbPromise;
}

function tx(mode, fn) {
    return openDb().then((db) => new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const out = fn(t.objectStore(STORE));
        t.oncomplete = () => resolve(out?.result ?? out);
        t.onerror = () => reject(t.error || new Error('Could not save the moodboard'));
        t.onabort = () => reject(t.error || new Error('Could not save the moodboard (storage may be full)'));
    }));
}

const notify = () => listeners.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
export function onMoodboardsChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** All moodboards, most recently changed first. */
export async function listBoards() {
    const all = await tx('readonly', (s) => s.getAll());
    return (all || []).sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
}

export async function getBoard(id) {
    if (!id) return null;
    return (await tx('readonly', (s) => s.get(id))) || null;
}

async function put(board) {
    board.updated = new Date().toISOString();
    await tx('readwrite', (s) => s.put(board));
    notify();
    return board;
}

export async function createBoard(name) {
    return put({ id: newId(), name: (name || '').trim() || 'Untitled moodboard', notes: '', images: [], created: new Date().toISOString() });
}

export async function renameBoard(id, name) {
    const b = await getBoard(id); if (!b) return null;
    b.name = (name || '').trim() || b.name;
    return put(b);
}

export async function setNotes(id, notes) {
    const b = await getBoard(id); if (!b) return null;
    b.notes = String(notes || '').slice(0, 1000);
    return put(b);
}

export async function deleteBoard(id) {
    const b = await getBoard(id);
    b?.images.forEach((im) => { URL.revokeObjectURL(thumbUrls.get(im.id)); thumbUrls.delete(im.id); });
    await tx('readwrite', (s) => s.delete(id));
    notify();
}

async function makeThumb(blob) {
    try {
        const bmp = await createImageBitmap(blob);
        const scale = Math.min(1, THUMB_PX / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bmp.width * scale)); c.height = Math.max(1, Math.round(bmp.height * scale));
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
        return { thumb: out || blob, width: bmp.width, height: bmp.height };
    } catch {
        return null; // not a picture the browser can read
    }
}

/**
 * Adds pictures (File or Blob objects) to a moodboard. Returns how many were
 * added and how many were skipped (not pictures, or the board is full).
 */
export async function addImages(id, files, names = []) {
    const b = await getBoard(id); if (!b) throw new Error('That moodboard no longer exists');
    let added = 0, skipped = 0;
    for (let i = 0; i < files.length; i++) {
        const f = files[i];
        if (b.images.length >= MAX_BOARD_IMAGES || !f || !/^image\//.test(f.type || 'image/')) { skipped++; continue; }
        const small = await shrinkImage(f instanceof File ? f : new File([f], names[i] || 'picture.png', { type: f.type || 'image/png' }));
        const info = await makeThumb(small);
        if (!info) { skipped++; continue; }
        b.images.push({ id: newId(), name: names[i] || f.name || 'picture', blob: small, thumb: info.thumb, width: info.width, height: info.height, kieUrl: '', uploadedAt: 0 });
        added++;
    }
    if (added) await put(b);
    return { added, skipped };
}

export async function removeImage(id, imageId) {
    const b = await getBoard(id); if (!b) return;
    b.images = b.images.filter((im) => im.id !== imageId);
    URL.revokeObjectURL(thumbUrls.get(imageId)); thumbUrls.delete(imageId);
    await put(b);
}

/** Puts a moodboard's pictures in the given order (the first ones are sent first). */
export async function saveBoardOrder(id, imageIds) {
    const b = await getBoard(id); if (!b) return;
    const byId = new Map(b.images.map((im) => [im.id, im]));
    const ordered = imageIds.map((x) => byId.get(x)).filter(Boolean);
    b.images = ordered.concat(b.images.filter((im) => !imageIds.includes(im.id)));
    await put(b);
}

/** A thumbnail address for a moodboard picture. */
export function thumbUrl(im) {
    if (!im) return '';
    if (!thumbUrls.has(im.id)) thumbUrls.set(im.id, URL.createObjectURL(im.thumb || im.blob));
    return thumbUrls.get(im.id);
}

/**
 * Gets Kie.ai links for the first `count` pictures of a moodboard, uploading
 * any that were never uploaded or whose upload is too old.
 */
export async function boardImageUrls(id, count, onStatus = () => {}) {
    const b = await getBoard(id);
    if (!b) throw new Error('The chosen moodboard no longer exists. Pick another one.');
    const pick = b.images.slice(0, Math.max(0, count));
    const stale = pick.filter((im) => !im.kieUrl || Date.now() - (im.uploadedAt || 0) > UPLOAD_FRESH_MS);
    let done = 0;
    for (const im of stale) {
        onStatus(`Uploading moodboard ${++done}/${stale.length}…`);
        const file = new File([im.blob], im.name && /\.\w+$/.test(im.name) ? im.name : `moodboard-${im.id}.${(im.blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: im.blob.type || 'image/png' });
        im.kieUrl = await kie.uploadFile(file);
        im.uploadedAt = Date.now();
    }
    if (stale.length) await put(b);
    return pick.map((im) => im.kieUrl);
}

/**
 * The words added to the prompt so the model treats the moodboard as a style
 * reference. `first` is the @image number of its first picture (0 pictures:
 * only the style notes are used).
 */
export function moodboardPrompt(board, first, count) {
    if (!board) return '';
    const parts = [];
    if (count > 0) {
        // Every label is written out (some models, like Kling, read each one).
        const labels = Array.from({ length: count }, (_, i) => `@image${first + i}`);
        const range = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
        parts.push(`Moodboard: ${range} ${count === 1 ? 'is a style reference' : 'are a moodboard of style references'}. Match their look and feel (colour palette, lighting, mood, textures, composition style and overall aesthetic), but do not copy their content or subjects.`);
    }
    if (board.notes?.trim()) parts.push(`Style notes: ${board.notes.trim()}`);
    return parts.join(' ');
}
