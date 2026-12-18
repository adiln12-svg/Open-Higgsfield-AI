// Moodboards page: create moodboards, fill them with pictures (from your
// computer or your Library) and optional style notes. Use them from the
// Moodboard button in the Image, Video and Cinema studios.
import {
    listBoards, getBoard, createBoard, renameBoard, setNotes, deleteBoard,
    addImages, removeImage, saveBoardOrder, thumbUrl, MAX_BOARD_IMAGES,
} from '../lib/moodboards.js';
import { getLibraryItems, localCopies } from '../lib/library.js';
import { fetchMedia } from '../lib/mediaProxy.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let openBoardId = null; // remembered while the app is open

export function MoodboardsPage() {
    const page = document.createElement('div');
    page.className = 'mb-page';

    const showList = async () => {
        openBoardId = null;
        const boards = await listBoards();
        page.innerHTML = `
            <div class="mb-head">
                <div>
                    <h1 class="display text-white mb-2" style="font-size:clamp(40px,5vw,64px)">Mood<span class="serif-i">boards</span></h1>
                    <p class="lede text-sm">Collect pictures that capture a look and feel, then pick a moodboard in the Image, Video or Cinema studio to steer a generation's colours, light and mood.</p>
                </div>
                <form class="mb-new" data-new>
                    <input type="text" name="name" maxlength="80" placeholder="New moodboard name" aria-label="New moodboard name">
                    <button type="submit" class="cta-generate">Create<span class="cta-arrow">+</span></button>
                </form>
            </div>
            <div class="mb-grid">${boards.length ? boards.map((b) => `
                <button type="button" class="mb-card" data-id="${esc(b.id)}">
                    <div class="mb-card__cover ${b.images.length ? '' : 'is-empty'}">
                        ${b.images.length ? b.images.slice(0, 4).map((im) => `<img src="${thumbUrl(im)}" alt="" loading="lazy">`).join('') : '<span>No pictures yet</span>'}
                    </div>
                    <div class="mb-card__info">
                        <strong>${esc(b.name)}</strong>
                        <span>${b.images.length} picture${b.images.length === 1 ? '' : 's'}${b.notes ? ' · has style notes' : ''}</span>
                    </div>
                </button>`).join('') : `
                <div class="lib-empty" style="grid-column:1/-1">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>
                    <p>No moodboards yet. Give your first one a name above, e.g. "Warm film look" or "Neon night".</p>
                </div>`}
            </div>`;
        page.querySelector('[data-new]').onsubmit = async (e) => {
            e.preventDefault();
            const input = e.currentTarget.elements.name;
            const b = await createBoard(input.value);
            showBoard(b.id);
        };
        page.querySelectorAll('[data-id]').forEach((el) => { el.onclick = () => showBoard(el.dataset.id); });
    };

    const showBoard = async (id) => {
        const b = await getBoard(id);
        if (!b) return showList();
        openBoardId = id;
        page.innerHTML = `
            <button type="button" class="mb-back" data-back>← All moodboards</button>
            <div class="mb-board-head">
                <input class="mb-name" data-name value="${esc(b.name)}" maxlength="80" aria-label="Moodboard name">
                <div class="mb-board-actions">
                    <button type="button" class="ghost-pill" data-add>Add pictures</button>
                    <button type="button" class="ghost-pill" data-from-lib>Add from Library</button>
                    <button type="button" class="ghost-pill lib-danger" data-delete>Delete moodboard</button>
                </div>
            </div>
            <label class="mb-notes-label" for="mb-notes">Style notes <small>(optional, added to the prompt, e.g. "35mm film grain, muted teal and orange, soft window light")</small></label>
            <textarea id="mb-notes" class="mb-notes" data-notes maxlength="1000" rows="2" placeholder="Describe the look in a few words">${esc(b.notes)}</textarea>
            <p class="mb-status" data-status>${b.images.length} of ${MAX_BOARD_IMAGES} pictures. Models take a limited number of reference pictures, so the first ones are used first; drag to reorder.</p>
            <div class="mb-drop" data-drop>
                ${b.images.length ? '' : '<p>Drop pictures here, or use "Add pictures".</p>'}
                <div class="mb-images">${b.images.map((im, i) => `
                    <div class="mb-image" draggable="true" data-img="${esc(im.id)}">
                        <img src="${thumbUrl(im)}" alt="">
                        <span class="mb-image__n">${i + 1}</span>
                        <button type="button" class="mb-image__x" data-remove="${esc(im.id)}" title="Remove from this moodboard">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M18 6 6 18M6 6l12 12"/></svg>
                        </button>
                    </div>`).join('')}
                </div>
            </div>
            <input type="file" accept="image/*" multiple hidden data-file>`;

        const status = page.querySelector('[data-status]');
        const say = (t) => { status.textContent = t; };
        const add = async (files, names) => {
            if (!files.length) return;
            say(`Adding ${files.length} picture${files.length === 1 ? '' : 's'}…`);
            try {
                const { added, skipped } = await addImages(id, files, names);
                await showBoard(id);
                if (skipped) page.querySelector('[data-status]').textContent = `Added ${added}. ${skipped} skipped (not a picture, or the moodboard is full at ${MAX_BOARD_IMAGES}).`;
            } catch (e) {
                say(`Could not add pictures: ${e.message}`);
            }
        };

        page.querySelector('[data-back]').onclick = showList;
        const nameEl = page.querySelector('[data-name]');
        nameEl.onchange = () => renameBoard(id, nameEl.value);
        nameEl.onkeydown = (e) => { if (e.key === 'Enter') nameEl.blur(); };
        let notesTimer;
        const notesEl = page.querySelector('[data-notes]');
        notesEl.oninput = () => { clearTimeout(notesTimer); notesTimer = setTimeout(() => setNotes(id, notesEl.value), 500); };
        notesEl.onblur = () => { clearTimeout(notesTimer); setNotes(id, notesEl.value); };

        const fileEl = page.querySelector('[data-file]');
        page.querySelector('[data-add]').onclick = () => fileEl.click();
        fileEl.onchange = () => add([...fileEl.files]);
        const drop = page.querySelector('[data-drop]');
        drop.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); drop.classList.add('is-over'); } });
        drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
        drop.addEventListener('drop', (e) => {
            drop.classList.remove('is-over');
            if (!e.dataTransfer?.files?.length) return;
            e.preventDefault();
            add([...e.dataTransfer.files]);
        });

        page.querySelectorAll('[data-remove]').forEach((el) => {
            el.onclick = async (e) => { e.stopPropagation(); await removeImage(id, el.dataset.remove); showBoard(id); };
        });

        // Drag a picture onto another to change the order (the first ones are sent first).
        let dragId = null;
        page.querySelectorAll('.mb-image').forEach((el) => {
            el.addEventListener('dragstart', (e) => { dragId = el.dataset.img; e.dataTransfer.effectAllowed = 'move'; });
            el.addEventListener('dragover', (e) => { if (dragId) { e.preventDefault(); el.classList.add('is-target'); } });
            el.addEventListener('dragleave', () => el.classList.remove('is-target'));
            el.addEventListener('drop', async (e) => {
                el.classList.remove('is-target');
                if (!dragId || dragId === el.dataset.img) return;
                e.preventDefault(); e.stopPropagation();
                await reorder(id, dragId, el.dataset.img);
                dragId = null;
                showBoard(id);
            });
            el.addEventListener('dragend', () => { dragId = null; });
        });

        page.querySelector('[data-delete]').onclick = async () => {
            if (!window.confirm(`Delete the moodboard "${b.name}" and its pictures? (The pictures stay in your Library and on your computer if they came from there.)`)) return;
            await deleteBoard(id);
            showList();
        };
        page.querySelector('[data-from-lib]').onclick = () => pickFromLibrary(async (items) => {
            say(`Adding ${items.length} picture${items.length === 1 ? '' : 's'} from your Library…`);
            const files = [];
            const names = [];
            let failed = 0;
            for (const it of items) {
                try {
                    const res = it.local ? await fetch(it.local) : await fetchMedia(it.url);
                    if (!res.ok) throw new Error(String(res.status));
                    files.push(await res.blob());
                    names.push(`${it.modelName.replace(/[^a-z0-9]+/gi, '-')}.png`);
                } catch { failed++; }
            }
            await add(files, names);
            if (failed) page.querySelector('[data-status]').textContent += ` ${failed} could not be loaded (Kie.ai may have deleted them).`;
        });
    };

    if (openBoardId) showBoard(openBoardId); else showList();
    return page;
}

async function reorder(boardId, moveId, beforeId) {
    const b = await getBoard(boardId);
    if (!b) return;
    const ids = b.images.map((im) => im.id).filter((x) => x !== moveId);
    const to = ids.indexOf(beforeId);
    ids.splice(to < 0 ? ids.length : to, 0, moveId);
    await saveBoardOrder(boardId, ids);
}

// A window listing your Library's pictures to tick and add.
async function pickFromLibrary(onDone) {
    const [items, copies] = await Promise.all([getLibraryItems(), localCopies()]);
    const pics = items.filter((it) => it.type === 'image');
    pics.forEach((it) => { if (copies[it.url]) it.local = copies[it.url]; });
    const overlay = document.createElement('div');
    overlay.className = 'lib-preview';
    overlay.innerHTML = `
        <div class="lib-preview__top">
            <div><p class="text-white font-semibold">Add from your Library</p><p class="lib-preview__meta">Tick the pictures to add to this moodboard.</p></div>
            <button type="button" class="lib-preview__close" data-close title="Close (Esc)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
        </div>
        <div class="mb-pick">${pics.length ? pics.map((it, i) => `
            <label class="mb-pick__item"><input type="checkbox" data-i="${i}"><img src="${esc(it.local || it.url)}" alt="" loading="lazy"><span class="lib-model-tag">${esc(it.modelName)}</span></label>`).join('')
            : '<p class="lib-empty" style="grid-column:1/-1">Your Library has no pictures yet.</p>'}
        </div>
        <div class="lib-preview__bottom"><div class="lib-preview__actions">
            <button type="button" class="cta-generate" data-ok disabled>Add pictures</button>
            <button type="button" class="ghost-pill" data-cancel>Cancel</button>
        </div></div>`;
    document.body.appendChild(overlay);
    const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    const ok = overlay.querySelector('[data-ok]');
    const chosen = () => [...overlay.querySelectorAll('input:checked')].map((c) => pics[Number(c.dataset.i)]);
    overlay.addEventListener('change', () => {
        const n = chosen().length;
        ok.disabled = !n;
        ok.textContent = n ? `Add ${n} picture${n === 1 ? '' : 's'}` : 'Add pictures';
    });
    overlay.querySelector('[data-close]').onclick = close;
    overlay.querySelector('[data-cancel]').onclick = close;
    ok.onclick = () => { const list = chosen(); close(); onDone(list); };
}
