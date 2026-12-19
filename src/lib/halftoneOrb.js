// Animated halftone brain drawn as a grid of dots: the shape and shading come
// from a brain scan, lit by a light that follows the pointer, gently breathing,
// with a faint dot field around it.
import { BRAIN_MAP, BRAIN_W, BRAIN_H } from './brainMap.js';

const TEX = Uint8Array.from(atob(BRAIN_MAP), (c) => c.charCodeAt(0));
// Brightness 0..1 at (u, v) in 0..1, smoothly blended between map points.
function sample(u, v) {
    const x = u * (BRAIN_W - 1), y = v * (BRAIN_H - 1);
    if (x < 0 || y < 0 || x > BRAIN_W - 1 || y > BRAIN_H - 1) return 0;
    const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(x0 + 1, BRAIN_W - 1), y1 = Math.min(y0 + 1, BRAIN_H - 1);
    const fx = x - x0, fy = y - y0;
    const a = TEX[y0 * BRAIN_W + x0], b = TEX[y0 * BRAIN_W + x1], c = TEX[y1 * BRAIN_W + x0], d = TEX[y1 * BRAIN_W + x1];
    return ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy) / 255;
}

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

    // The brain's dots are worked out once per size (shape, shading and the
    // tilt of each fold); each frame only re-lights them, so it stays smooth.
    let cache = null;
    function build() {
        const mobile = w < 768;
        const cx = mobile ? w * 0.5 : w * 0.28;
        const cy = mobile ? h * 0.36 : h * 0.47;
        const R = mobile ? Math.min(w * 0.36, h * 0.2) : Math.min(w * 0.17, h * 0.3);
        const bh = R * 2.3, bw = bh * (428 / 574), rx = bw / 2, ry = bh / 2;
        const step = mobile ? 5 : 6;      // fine dots inside the brain
        const fstep = mobile ? 7 : 9;     // the faint field keeps the old spacing
        const g = 1 / BRAIN_W, bump = 1.4;
        const dots = [];
        for (let y = cy - ry + step / 2; y < cy + ry; y += step) {
            for (let x = cx - rx + step / 2; x < cx + rx; x += step) {
                const ex = (x - cx) / rx, ey = (y - cy) / ry;
                const u = 0.5 + ex / 2, v = 0.5 + ey / 2;
                const tex = sample(u, v);
                if (tex <= 0.02) continue;
                const gx = sample(u + g, v) - sample(u - g, v), gy = sample(u, v + g) - sample(u, v - g);
                const e2 = Math.min(1, ex * ex + ey * ey);
                let nx = ex - gx * bump, ny = ey - gy * bump, nz = Math.sqrt(Math.max(0.04, 1 - e2));
                const nl = Math.hypot(nx, ny, nz);
                dots.push(x, y, Math.pow(tex, 0.8), nx / nl, ny / nl, nz / nl, Math.hypot(x - cx, y - cy));
            }
        }
        const field = [];
        for (let y = fstep / 2; y < h; y += fstep) {
            for (let x = fstep / 2; x < w; x += fstep) {
                const ex = (x - cx) / rx, ey = (y - cy) / ry;
                if (sample(0.5 + ex / 2, 0.5 + ey / 2) > 0.02) continue;
                const d = Math.max(0, Math.hypot(ex, ey) - 1) * Math.min(rx, ry);
                const f = Math.max(0, 1 - d / (R * 2.4));
                if (f > 0.02) field.push(x, y, f, Math.hypot(x - cx, y - cy));
            }
        }
        cache = { key: `${w}x${h}`, dots, field, step };
    }

    function frame(tms) {
        const t = tms / 1000;
        light.x += (light.tx - light.x) * 0.05; light.y += (light.ty - light.y) * 0.05;
        ctx.clearRect(0, 0, w, h);
        if (!cache || cache.key !== `${w}x${h}`) build();
        const { dots, field, step } = cache;
        const lz = Math.sqrt(Math.max(0.05, 1 - light.x * light.x - light.y * light.y));

        // faint field that pulses outward from the brain
        for (let i = 0; i < field.length; i += 4) {
            const f = field[i + 2];
            const pulse = 0.5 + 0.5 * Math.sin(field[i + 3] / 18 - t * 1.6);
            ctx.fillStyle = `rgba(146,156,219,${0.05 + 0.18 * f * f * pulse})`;
            ctx.beginPath(); ctx.arc(field[i], field[i + 1], 0.9 + f * 0.9, 0, 6.283); ctx.fill();
        }
        // the brain: shading from the scan, lit by the pointer, gently breathing
        for (let i = 0; i < dots.length; i += 7) {
            const tex = dots[i + 2];
            let lit = dots[i + 3] * light.x + dots[i + 4] * light.y + dots[i + 5] * lz;
            lit = Math.max(0, lit) * 0.75 + 0.25;
            const wave = 1 + 0.06 * Math.sin(dots[i + 6] / 26 - t * 1.4);
            const v = Math.min(1, tex * (0.55 + 0.6 * lit) * wave);
            const size = (step / 2) * (0.2 + 0.85 * v);
            // Fade Blue highlights fading to Mode Purple in the shade (Ninth Sphere palette)
            const r = Math.round(146 + 91 * v * v), gg = Math.round(156 + 86 * v * v), b = Math.round(219 + 36 * v);
            ctx.fillStyle = `rgba(${r},${gg},${b},${0.25 + 0.75 * v})`;
            ctx.beginPath(); ctx.arc(dots[i], dots[i + 1], size, 0, 6.283); ctx.fill();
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
