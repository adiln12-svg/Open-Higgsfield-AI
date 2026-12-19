// The standing figure in the home page's section 02, drawn with the same
// halftone dots as the hero's brain: Mode Purple shading lit by a light that
// follows the pointer, gently breathing. It sits in the section's bottom-right
// corner and runs off the edge, so only its head, an arm and shoulder show.
import { FIGURE_W, FIGURE_H, FIGURE_MASK, FIGURE_HEIGHT } from './figureMap.js';

const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const MASK = decode(FIGURE_MASK), HEIGHT = decode(FIGURE_HEIGHT);

// Value 0..1 of a map at (u, v) in 0..1, smoothly blended between points.
function sample(map, u, v) {
    const x = u * (FIGURE_W - 1), y = v * (FIGURE_H - 1);
    if (x < 0 || y < 0 || x > FIGURE_W - 1 || y > FIGURE_H - 1) return 0;
    const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(x0 + 1, FIGURE_W - 1), y1 = Math.min(y0 + 1, FIGURE_H - 1);
    const fx = x - x0, fy = y - y0;
    const a = map[y0 * FIGURE_W + x0], b = map[y0 * FIGURE_W + x1], c = map[y1 * FIGURE_W + x0], d = map[y1 * FIGURE_W + x1];
    return ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy) / 255;
}

export function createHalftoneFigure(canvas, host) {
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, sh = 0, raf = 0, visible = false;
    const light = { x: -0.45, y: -0.55, tx: -0.45, ty: -0.55 };

    function resize() {
        const r = host.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        w = r.width; sh = r.height;
        // reach down past the section to the header line of the section below, and stop there
        const line = host.nextElementSibling?.querySelector('.hp-head');
        const extra = line ? Math.max(0, line.getBoundingClientRect().top - r.bottom) : 0;
        h = sh + extra;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // Dots are worked out once per size; each frame only re-lights them.
    let cache = null;
    function build() {
        const mobile = w < 768;
        const fh = sh * (mobile ? 1.0 : 1.32);            // much taller than the section
        const fw = fh * (FIGURE_W / FIGURE_H);
        const cx = w * 0.86;                           // centre near the right edge
        const top = sh * (mobile ? 0.55 : 0.5);
        const left = cx - fw / 2;
        const step = mobile ? 5 : 6;
        const gu = 1 / FIGURE_W, gv = 1 / FIGURE_H, bump = 9;
        const dots = [];
        const x0 = Math.max(step / 2, left), y0 = Math.max(step / 2, top);
        for (let y = y0 - ((y0 - step / 2) % step); y < Math.min(h, top + fh); y += step) {
            for (let x = x0 - ((x0 - step / 2) % step); x < Math.min(w, left + fw); x += step) {
                const u = (x - left) / fw, v = (y - top) / fh;
                const m = sample(MASK, u, v);
                if (m <= 0.05) continue;
                const hh = sample(HEIGHT, u, v);
                const gx = sample(HEIGHT, u + gu, v) - sample(HEIGHT, u - gu, v);
                const gy = sample(HEIGHT, u, v + gv) - sample(HEIGHT, u, v - gv);
                let nx = -gx * bump, ny = -gy * bump, nz = 1;
                const nl = Math.hypot(nx, ny, nz);
                const tex = m * (0.5 + 0.5 * hh);
                dots.push(x, y, tex, nx / nl, ny / nl, nz / nl, Math.hypot(x - cx, y - top));
            }
        }
        cache = { key: `${w}x${h}`, dots, step };
    }

    function frame(tms) {
        const t = tms / 1000;
        light.x += (light.tx - light.x) * 0.05; light.y += (light.ty - light.y) * 0.05;
        ctx.clearRect(0, 0, w, h);
        if (!cache || cache.key !== `${w}x${h}`) build();
        const { dots, step } = cache;
        const lz = Math.sqrt(Math.max(0.05, 1 - light.x * light.x - light.y * light.y));
        for (let i = 0; i < dots.length; i += 7) {
            const tex = dots[i + 2];
            let lit = dots[i + 3] * light.x + dots[i + 4] * light.y + dots[i + 5] * lz;
            lit = Math.max(0, lit) * 0.75 + 0.25;
            const wave = 1 + 0.06 * Math.sin(dots[i + 6] / 26 - t * 1.4);
            const v = Math.min(1, tex * (0.55 + 0.6 * lit) * wave);
            const size = (step / 2) * (0.2 + 0.85 * v);
            // Fade Blue highlights fading to Mode Purple in the shade, as on the brain
            const r = Math.round(146 + 91 * v * v), g = Math.round(156 + 86 * v * v), b = Math.round(219 + 36 * v);
            ctx.fillStyle = `rgba(${r},${g},${b},${0.25 + 0.75 * v})`;
            ctx.beginPath(); ctx.arc(dots[i], dots[i + 1], size, 0, 6.283); ctx.fill();
        }
        raf = 0;
        if (!reduce && visible && canvas.isConnected) raf = requestAnimationFrame(frame);
    }
    const start = () => { if (!raf) raf = requestAnimationFrame(frame); };

    const onMove = (e) => {
        const r = host.getBoundingClientRect();
        light.tx = Math.max(-0.8, Math.min(0.8, ((e.clientX - r.left) / r.width - 0.5) * 1.6));
        light.ty = Math.max(-0.8, Math.min(0.8, ((e.clientY - r.top) / r.height - 0.5) * 1.6));
    };
    host.addEventListener('pointermove', onMove);
    const ro = new ResizeObserver(() => { resize(); cache = null; start(); });
    ro.observe(host);
    // only animate while the section is on screen
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); });
    io.observe(host);
    resize();
    start();
    const mo = new MutationObserver(() => {
        if (!canvas.isConnected) { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect(); }
    });
    requestAnimationFrame(() => canvas.parentNode && mo.observe(document.body, { childList: true, subtree: true }));
}
