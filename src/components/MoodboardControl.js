// The "Moodboard" button in the Image, Video and Cinema studios: pick one of
// your moodboards to use as a look-and-feel reference (optional), or none.
import { listBoards, getBoard, thumbUrl, onMoodboardsChange } from '../lib/moodboards.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class="opacity-60 text-secondary"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>';

/**
 * onChange(board|null) runs when the choice changes (or the chosen board is
 * edited elsewhere). Returns { el, getBoard(), clear() }.
 */
export function createMoodboardControl({ onChange = () => {}, id = 'moodboard-btn' } = {}) {
    let chosen = null; // the full board object
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = id;
    btn.className = 'flex items-center gap-1.5 md:gap-2.5 px-3 md:px-4 py-2 md:py-2.5 bg-white/5 hover:bg-white/10 rounded-xl md:rounded-2xl transition-all border border-white/5 group whitespace-nowrap ctl-pill';
    btn.setAttribute('data-tooltip', 'Use a moodboard as a reference for the look and feel (optional)');
    const paint = () => {
        btn.innerHTML = `${chosen && chosen.images[0] ? `<img src="${thumbUrl(chosen.images[0])}" class="w-5 h-5 rounded object-cover" alt="">` : ICON}
            <span id="${id}-label" class="text-xs font-bold ${chosen ? 'text-primary' : 'text-white'} group-hover:text-primary transition-colors">${chosen ? esc(chosen.name) : 'Moodboard'}</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" class="opacity-20 group-hover:opacity-100 transition-opacity"><path d="M6 9l6 6 6-6"/></svg>`;
        btn.classList.toggle('has-moodboard', !!chosen);
    };
    paint();

    let menu = null;
    const closeMenu = () => { menu?.remove(); menu = null; document.removeEventListener('click', outside, true); };
    const outside = (e) => { if (menu && !menu.contains(e.target) && !btn.contains(e.target)) closeMenu(); };

    const choose = (board) => {
        chosen = board;
        paint();
        closeMenu();
        onChange(chosen);
    };

    const openMenu = async () => {
        const boards = await listBoards();
        menu = document.createElement('div');
        menu.className = 'mb-menu glass';
        menu.innerHTML = `
            <p class="mb-menu__title">Moodboard</p>
            <p class="mb-menu__hint">Optional. Its pictures guide the look and feel (colours, light, mood), not the content.</p>
            <button type="button" class="mb-menu__item ${chosen ? '' : 'is-on'}" data-none>
                <span class="mb-menu__thumbs is-none">—</span><span class="mb-menu__name">No moodboard</span>
            </button>
            ${boards.map((b) => `
                <button type="button" class="mb-menu__item ${chosen?.id === b.id ? 'is-on' : ''}" data-id="${esc(b.id)}" ${b.images.length || b.notes ? '' : 'disabled title="This moodboard is empty: add pictures to it first"'}>
                    <span class="mb-menu__thumbs">${b.images.slice(0, 3).map((im) => `<img src="${thumbUrl(im)}" alt="">`).join('') || '<span>empty</span>'}</span>
                    <span class="mb-menu__name">${esc(b.name)}<small>${b.images.length} picture${b.images.length === 1 ? '' : 's'}${b.notes ? ' · notes' : ''}</small></span>
                </button>`).join('')}
            <button type="button" class="mb-menu__manage" data-manage>${boards.length ? 'Create or edit moodboards' : 'Create your first moodboard'} →</button>`;
        document.body.appendChild(menu);
        const r = btn.getBoundingClientRect();
        const h = menu.offsetHeight;
        menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8))}px`;
        menu.style.top = `${r.top - h - 8 > 8 ? r.top - h - 8 : r.bottom + 8}px`;
        menu.querySelector('[data-none]').onclick = (e) => { e.stopPropagation(); choose(null); };
        menu.querySelectorAll('[data-id]').forEach((el) => {
            el.onclick = async (e) => { e.stopPropagation(); choose(await getBoard(el.dataset.id)); };
        });
        menu.querySelector('[data-manage]').onclick = (e) => {
            e.stopPropagation(); closeMenu();
            window.dispatchEvent(new CustomEvent('navigate', { detail: { page: 'moodboards' } }));
        };
        setTimeout(() => document.addEventListener('click', outside, true), 0);
    };

    btn.onclick = (e) => {
        e.stopPropagation();
        if (menu) closeMenu(); else openMenu();
    };

    // The chosen board was edited or deleted on the Moodboards page.
    const off = onMoodboardsChange(async () => {
        if (!btn.isConnected) { off(); return; }
        if (!chosen) return;
        const fresh = await getBoard(chosen.id);
        chosen = fresh && (fresh.images.length || fresh.notes) ? fresh : null;
        paint();
        onChange(chosen);
    });

    return { el: btn, getBoard: () => chosen, clear: () => { if (chosen) choose(null); } };
}
