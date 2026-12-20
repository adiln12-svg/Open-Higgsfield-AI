// Make photos smaller before uploading, so uploads finish much faster.
// Phone photos are often 4000+ pixels and 5–12 MB; every model here works
// fine with 2048 pixels on the longest side (every model here reads
// references at 2K or less), which keeps a photo around 0.5–1 MB.
const MAX_SIDE = 2048;
const SMALL_ENOUGH = 1024 * 1024; // files under 1 MB that fit are sent as they are

const loadImage = (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not an image the browser can read')); };
    img.src = url;
});

const hasTransparency = (ctx, w, h) => {
    // Check a small copy; enough to spot any see-through area.
    const s = document.createElement('canvas');
    const k = Math.min(1, 256 / Math.max(w, h));
    s.width = Math.max(1, Math.round(w * k)); s.height = Math.max(1, Math.round(h * k));
    const sctx = s.getContext('2d');
    sctx.drawImage(ctx.canvas, 0, 0, s.width, s.height);
    const d = sctx.getImageData(0, 0, s.width, s.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    return false;
};

export async function shrinkImage(file) {
    try {
        if (!file?.type?.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
        const img = await loadImage(file);
        const w0 = img.naturalWidth, h0 = img.naturalHeight;
        const scale = Math.min(1, MAX_SIDE / Math.max(w0, h0));
        if (scale === 1 && file.size <= SMALL_ENOUGH) return file;
        const w = Math.round(w0 * scale), h = Math.round(h0 * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        const keepAlpha = file.type !== 'image/jpeg' && hasTransparency(ctx, w, h);
        const type = keepAlpha ? 'image/png' : 'image/jpeg';
        const blob = await new Promise(r => canvas.toBlob(r, type, 0.9));
        if (!blob || blob.size >= file.size) return file; // no gain: send the original
        const base = (file.name || 'image').replace(/\.[^.]+$/, '');
        return new File([blob], `${base}.${keepAlpha ? 'png' : 'jpg'}`, { type });
    } catch {
        return file; // anything unusual: just upload the original
    }
}
