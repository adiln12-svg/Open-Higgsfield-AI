// Animated halftone blob drawn as a grid of dots: an organic sphere lit by a
// light that follows the pointer, plus a faint dot field around it.
export function createHalftoneOrb(canvas, host) {
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, dpr = 1, raf = 0;
    const light = { x: -0.45, y: -0.55, tx: -0.45, ty: -0.55 };

    function resize() {
        const r = host.getBoundingClientRect();
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        w = r.width; h = r.height;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function frame(tms) {
        const t = tms / 1000;
        light.x += (light.tx - light.x) * 0.05; light.y += (light.ty - light.y) * 0.05;
        ctx.clearRect(0, 0, w, h);
        const mobile = w < 768;
        const cx = mobile ? w * 0.5 : w * 0.28;
        const cy = mobile ? h * 0.34 : h * 0.46;
        const R = mobile ? Math.min(w * 0.36, h * 0.2) : Math.min(w * 0.17, h * 0.3);
        const step = mobile ? 7 : 9;
        const lz = Math.sqrt(Math.max(0.05, 1 - light.x * light.x - light.y * light.y));

        for (let y = step / 2; y < h; y += step) {
            for (let x = step / 2; x < w; x += step) {
                const dx = x - cx, dy = y - cy;
                const d = Math.hypot(dx, dy);
                const th = Math.atan2(dy, dx);
                const wob = 1 + 0.05 * Math.sin(5 * th + t * 0.8) + 0.025 * Math.sin(9 * th - t * 1.2) + 0.03 * Math.sin(2 * th + t * 0.4);
                const rr = R * wob;
                if (d < rr) {
                    const nx = dx / rr, ny = dy / rr;
                    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
                    let lit = nx * light.x + ny * light.y + nz * lz;
                    lit = Math.max(0, lit) * 0.85 + 0.15 * nz;
                    const rim = Math.pow(1 - nz, 3) * 0.6;
                    const v = Math.min(1, lit + rim);
                    const size = (step / 2) * (0.25 + 0.75 * v);
                    // Fade Blue highlights fading to Mode Purple in the shade (Ninth Sphere palette)
                    const r = Math.round(146 + 91 * v * v), g = Math.round(156 + 86 * v * v), b = Math.round(219 + 36 * v);
                    ctx.fillStyle = `rgba(${r},${g},${b},${0.35 + 0.65 * v})`;
                    ctx.beginPath(); ctx.arc(x, y, size, 0, 6.283); ctx.fill();
                } else {
                    // faint field that fades with distance from the orb
                    const f = Math.max(0, 1 - (d - rr) / (R * 2.4));
                    if (f <= 0.02) continue;
                    const pulse = 0.5 + 0.5 * Math.sin(d / 18 - t * 1.6);
                    ctx.fillStyle = `rgba(146,156,219,${0.05 + 0.18 * f * f * pulse})`;
                    ctx.beginPath(); ctx.arc(x, y, 0.9 + f * 0.9, 0, 6.283); ctx.fill();
                }
            }
        }
        if (!reduce && canvas.isConnected) raf = requestAnimationFrame(frame);
    }

    const onMove = (e) => {
        const r = host.getBoundingClientRect();
        light.tx = Math.max(-0.8, Math.min(0.8, ((e.clientX - r.left) / r.width - 0.5) * 1.6));
        light.ty = Math.max(-0.8, Math.min(0.8, ((e.clientY - r.top) / r.height - 0.5) * 1.6));
    };
    host.addEventListener('pointermove', onMove);
    const ro = new ResizeObserver(() => { resize(); if (reduce) frame(0); });
    ro.observe(host);
    resize();
    raf = requestAnimationFrame(frame);
    // stop when the page is navigated away
    const mo = new MutationObserver(() => { if (!canvas.isConnected) { cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect(); } });
    requestAnimationFrame(() => canvas.parentNode && mo.observe(document.body, { childList: true, subtree: true }));
}
