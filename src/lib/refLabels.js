// Reference labels: every uploaded reference gets a fixed label in upload
// order (@image1, @image2 … and @video1). You type those labels in the prompt;
// before sending, they are rewritten into the wording each model understands:
//   Kling (video and image):  @image_1, @video_1   (Kling's own syntax)
//   Muse:                     @Image1, @Video1     (Muse's own syntax)
//   HappyWan, Seedance, others: Image1, Video1      (HappyWan's documented wording)

const MENTION = /@(image|video)[\s_-]?(\d+)\b/gi;

const isKling = (modelId = '') => String(modelId).toLowerCase().includes('kling');
const isMuse = (modelId = '') => String(modelId).toLowerCase().startsWith('muse/');

/** Rewrites @image1 / @video1 (also @image-1, @image_1) for the chosen model. */
export function translateRefLabels(prompt, modelId) {
    if (!prompt) return prompt;
    const kling = isKling(modelId);
    const muse = isMuse(modelId);
    return prompt.replace(MENTION, (_, kind, n) => {
        const k = kind.toLowerCase();
        if (muse) return `@${k === 'image' ? 'Image' : 'Video'}${n}`; // Muse: @Image1, @Video1
        return kling ? `@${k}_${n}` : `${k === 'image' ? 'Image' : 'Video'}${n}`;
    });
}

/** Returns a plain-English problem if the prompt names a reference that isn't there, else null. */
export function checkRefLabels(prompt, imageCount, videoCount) {
    let maxImg = 0, maxVid = 0;
    for (const m of String(prompt || '').matchAll(MENTION)) {
        const n = Number(m[2]);
        if (m[1].toLowerCase() === 'image') maxImg = Math.max(maxImg, n); else maxVid = Math.max(maxVid, n);
    }
    const list = (kind, count) => count ? Array.from({ length: count }, (_, i) => `@${kind}${i + 1}`).join(', ') : 'none';
    if (maxImg > imageCount) {
        return `Your prompt mentions @image${maxImg}, but ${imageCount ? `only ${imageCount} reference image${imageCount > 1 ? 's are' : ' is'} added` : 'no reference images are added here'}.\n\nImage labels you can use: ${list('image', imageCount)}.`;
    }
    if (maxVid > videoCount) {
        return `Your prompt mentions @video${maxVid}, but ${videoCount ? 'only 1 reference video is added' : 'no reference video is added here'}.\n\nVideo labels you can use: ${list('video', videoCount)}.`;
    }
    return null;
}

/**
 * A row of labelled tags for the current references. Clicking a tag types its
 * label into the prompt. getItems() -> [{ label, thumb?, kind: 'image'|'video', name? }]
 */
export function createRefChips(getItems, textarea) {
    const el = document.createElement('div');
    el.className = 'flex flex-wrap items-center gap-2 px-2';
    el.id = 'ref-chips';
    let sig = null;
    const render = () => {
        let items = [];
        try { items = getItems() || []; } catch { items = []; }
        const next = JSON.stringify(items);
        if (next === sig) return;
        sig = next;
        el.innerHTML = '';
        el.style.display = items.length ? 'flex' : 'none';
        if (!items.length) return;
        const hint = document.createElement('span');
        hint.className = 'text-[10px] text-muted';
        hint.textContent = 'Click a label to add it to your prompt:';
        el.appendChild(hint);
        for (const it of items) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.dataset.label = it.label;
            chip.title = it.name ? `${it.label} — ${it.name}` : it.label;
            chip.className = 'flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-lg bg-white/5 border border-white/10 hover:border-primary/60 text-[11px] font-bold text-white';
            const media = it.kind === 'video'
                ? '<span class="w-6 h-6 rounded-md bg-primary/20 flex items-center justify-center"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-primary"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg></span>'
                : (it.thumb ? `<img src="${it.thumb}" class="w-6 h-6 rounded-md object-cover" alt="">` : '<span class="w-6 h-6 rounded-md bg-white/10"></span>');
            chip.innerHTML = `${media}<span>${it.label}</span>`;
            chip.onclick = (e) => {
                e.stopPropagation();
                const start = textarea.selectionStart ?? textarea.value.length;
                const end = textarea.selectionEnd ?? start;
                const before = textarea.value.slice(0, start);
                const text = (before && !/\s$/.test(before) ? ' ' : '') + it.label + ' ';
                textarea.setRangeText(text, start, end, 'end');
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
                textarea.focus();
            };
            el.appendChild(chip);
        }
    };
    let seen = false;
    const timer = setInterval(() => {
        if (el.isConnected) { seen = true; render(); }
        else if (seen) clearInterval(timer);
    }, 300);
    render();
    return { el, update: render };
}
