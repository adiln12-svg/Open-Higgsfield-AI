// Logs: every generation (like kie.ai's Logs page) and every error, kept on
// this computer. Click a row for the full details; Export saves everything
// as one file that can be sent along when something needs fixing.
import { modelName } from '../lib/library.js';
import { getLogs, onLogsChange, clearLogs } from '../lib/logs.js';

const PAGE_SIZE = 200;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isVideo = (url) => /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url);

function when(iso) {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return { day: '', time: '' };
    return {
        day: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }),
        time: d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    };
}

function duration(sec) {
    if (sec == null || !Number.isFinite(Number(sec))) return '—';
    const s = Math.round(Number(sec));
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

const STATUS = {
    submitting: ['Sending', 'is-run'],
    running: ['Generating', 'is-run'],
    success: ['Succeeded', 'is-ok'],
    failed: ['Failed', 'is-bad'],
};

function statusPill(status) {
    const [label, cls] = STATUS[status] || [status || 'Unknown', ''];
    return `<span class="log-status ${cls}">${esc(label)}</span>`;
}

function thumb(entry) {
    const url = entry.results?.[0];
    if (!url) return `<div class="log-thumb is-empty">${entry.status === 'failed' ? '×' : entry.status === 'success' ? '—' : '<span class="log-spin"></span>'}</div>`;
    return isVideo(url)
        ? `<div class="log-thumb"><video src="${esc(url)}" muted playsinline preload="metadata"></video></div>`
        : `<div class="log-thumb"><img src="${esc(url)}" alt="" loading="lazy"></div>`;
}

function pre(value) {
    if (value == null || value === '' || (typeof value === 'object' && !Object.keys(value).length)) return '';
    return `<pre class="log-pre">${esc(typeof value === 'string' ? value : JSON.stringify(value, null, 2))}</pre>`;
}

function activityDetail(e) {
    const links = (e.results || []).map((u, i) => `<a class="log-link" href="${esc(u)}" target="_blank" rel="noopener">Result ${i + 1} ↗</a>`).join('');
    return `
        <div class="log-detail">
            <div class="log-kv"><span>Task ID</span><code>${esc(e.taskId || '—')}</code>${e.taskId ? `<button type="button" class="log-copy" data-copy="${esc(e.taskId)}">Copy</button>` : ''}</div>
            <div class="log-kv"><span>Model</span><code>${e.model ? `${esc(modelName(e.model))} (${esc(e.model)})` : '—'}</code></div>
            <div class="log-kv"><span>Started</span><code>${esc(new Date(e.time).toLocaleString())}</code></div>
            ${e.kieSeconds != null ? `<div class="log-kv"><span>Kie.ai processing</span><code>${duration(e.kieSeconds)}</code></div>` : ''}
            ${links ? `<div class="log-kv"><span>Results</span><div class="log-links">${links}</div></div>` : ''}
            ${e.error ? `<div class="log-block"><span>Error</span>${pre(e.error)}</div>` : ''}
            ${e.prompt ? `<div class="log-block"><span>Prompt</span>${pre(e.prompt)}</div>` : ''}
            <div class="log-block"><span>Settings sent to Kie.ai</span>${pre(e.input) || '<code>—</code>'}</div>
        </div>`;
}

function errorDetail(e) {
    return `
        <div class="log-detail">
            <div class="log-kv"><span>When</span><code>${esc(new Date(e.time).toLocaleString())}</code></div>
            <div class="log-kv"><span>Where</span><code>${esc(e.source)}${e.page ? ` · ${esc(e.page)}` : ''}</code></div>
            ${e.version ? `<div class="log-kv"><span>App version</span><code>${esc(e.version)}</code></div>` : ''}
            <div class="log-block"><span>Message</span>${pre(e.message)}</div>
            ${e.detail ? `<div class="log-block"><span>Details</span>${pre(e.detail)}</div>` : ''}
            ${e.context ? `<div class="log-block"><span>Context</span>${pre(e.context)}</div>` : ''}
        </div>`;
}

export function LogsPage() {
    const ui = { tab: 'activity', filter: 'all', q: '', shown: PAGE_SIZE, open: new Set() };
    let logs = { activity: [], errors: [] };

    const root = document.createElement('section');
    root.className = 'logs-page';
    root.innerHTML = `
        <div class="logs-head">
            <span class="eyebrow">Activity &amp; errors</span>
            <h1 class="display logs-title">Your <span class="serif-i">logs</span></h1>
            <p class="lede">Every generation and every error, recorded on this computer. Click a row for full details.</p>
        </div>
        <div class="logs-stats"></div>
        <div class="logs-toolbar">
            <div class="logs-tabs"></div>
            <div class="logs-filters"></div>
            <input type="search" class="logs-search" placeholder="Search prompts, models, task IDs, errors…">
            <div class="logs-actions">
                <button type="button" class="ghost-pill" data-act="export">Export</button>
                ${window.vantageDesktop?.openLogFolder ? '<button type="button" class="ghost-pill" data-act="folder">Show log files</button>' : ''}
                <button type="button" class="ghost-pill" data-act="clear">Clear</button>
            </div>
        </div>
        <div class="logs-list"></div>`;

    const $ = (sel) => root.querySelector(sel);

    function matches(e) {
        if (ui.tab === 'activity') {
            if (ui.filter === 'ok' && e.status !== 'success') return false;
            if (ui.filter === 'run' && !['running', 'submitting'].includes(e.status)) return false;
            if (ui.filter === 'bad' && e.status !== 'failed') return false;
        } else {
            if (ui.filter === 'error' && e.level !== 'error') return false;
            if (ui.filter === 'warning' && e.level !== 'warning') return false;
        }
        if (!ui.q) return true;
        const hay = ui.tab === 'activity'
            ? [e.prompt, e.model, e.model && modelName(e.model), e.kind, e.taskId, e.error, e.status].join(' ')
            : [e.message, e.source, JSON.stringify(e.detail || '')].join(' ');
        return hay.toLowerCase().includes(ui.q.toLowerCase());
    }

    function renderStats() {
        const a = logs.activity;
        const ok = a.filter((e) => e.status === 'success').length;
        const bad = a.filter((e) => e.status === 'failed').length;
        const credits = a.reduce((sum, e) => sum + (Number(e.credits) || 0), 0);
        const errs = logs.errors.filter((e) => e.level === 'error').length;
        $('.logs-stats').innerHTML = [
            ['Generations', a.length],
            ['Succeeded', ok],
            ['Failed', bad],
            ['Credits used', Math.round(credits * 100) / 100],
            ['Errors', errs],
        ].map(([k, v]) => `<div class="logs-stat"><span class="mono-tag">${k}</span><strong>${v.toLocaleString()}</strong></div>`).join('');
    }

    function renderControls() {
        $('.logs-tabs').innerHTML = [['activity', `Activity · ${logs.activity.length}`], ['errors', `Errors · ${logs.errors.length}`]]
            .map(([k, label]) => `<button type="button" class="seg-tab ${ui.tab === k ? 'is-on' : ''}" data-tab="${k}">${label}</button>`).join('');
        const filters = ui.tab === 'activity'
            ? [['all', 'All'], ['ok', 'Succeeded'], ['run', 'In progress'], ['bad', 'Failed']]
            : [['all', 'All'], ['error', 'Errors'], ['warning', 'Warnings']];
        $('.logs-filters').innerHTML = filters
            .map(([k, label]) => `<button type="button" class="seg-tab ${ui.filter === k ? 'is-on' : ''}" data-filter="${k}">${label}</button>`).join('');
    }

    function renderList() {
        const rows = logs[ui.tab].filter(matches);
        const list = $('.logs-list');
        if (!rows.length) {
            list.innerHTML = `<div class="logs-empty">${logs[ui.tab].length
                ? 'Nothing matches this filter.'
                : ui.tab === 'activity' ? 'No generations yet. Everything you generate from now on appears here.' : 'No errors recorded. 🎉'}</div>`;
            return;
        }
        const head = ui.tab === 'activity'
            ? '<div class="log-row log-headrow is-activity"><span></span><span>Time</span><span>Type · Model</span><span>Prompt</span><span>Status</span><span>Credits</span><span>Took</span></div>'
            : '<div class="log-row log-headrow is-error"><span></span><span>Time</span><span>Where</span><span>Message</span></div>';
        const body = rows.slice(0, ui.shown).map((e) => {
            const t = when(e.time);
            const open = ui.open.has(e.id);
            if (ui.tab === 'activity') {
                return `<div class="log-item ${open ? 'is-open' : ''}" data-id="${e.id}">
                    <div class="log-row is-activity" data-toggle="${e.id}">
                        ${thumb(e)}
                        <span class="log-time"><b>${esc(t.time)}</b>${esc(t.day)}</span>
                        <span class="log-model"><b>${esc(e.kind)}</b>${esc(e.model ? modelName(e.model) : '')}</span>
                        <span class="log-prompt">${esc(e.prompt || (e.error ? e.error : '—'))}</span>
                        <span>${statusPill(e.status)}</span>
                        <span class="log-num">${e.credits != null ? esc(e.credits) : '—'}</span>
                        <span class="log-num">${duration(e.seconds)}</span>
                    </div>
                    ${open ? activityDetail(e) : ''}
                </div>`;
            }
            return `<div class="log-item ${open ? 'is-open' : ''}" data-id="${e.id}">
                <div class="log-row is-error" data-toggle="${e.id}">
                    <span class="log-level ${e.level === 'warning' ? 'is-warn' : ''}"></span>
                    <span class="log-time"><b>${esc(t.time)}</b>${esc(t.day)}</span>
                    <span class="log-model"><b>${esc(e.source)}</b>${e.level === 'warning' ? 'Warning' : 'Error'}</span>
                    <span class="log-prompt">${esc(e.message)}</span>
                </div>
                ${open ? errorDetail(e) : ''}
            </div>`;
        }).join('');
        const more = rows.length > ui.shown
            ? `<button type="button" class="ghost-pill logs-more" data-act="more">Show more (${rows.length - ui.shown} older)</button>` : '';
        list.innerHTML = head + body + more;
    }

    function render() { renderStats(); renderControls(); renderList(); }

    async function refresh() { logs = await getLogs(); render(); }

    root.addEventListener('click', async (ev) => {
        const t = ev.target.closest('button, [data-toggle], a');
        if (!t || t.tagName === 'A') return;
        if (t.dataset.tab) { ui.tab = t.dataset.tab; ui.filter = 'all'; ui.shown = PAGE_SIZE; render(); return; }
        if (t.dataset.filter) { ui.filter = t.dataset.filter; ui.shown = PAGE_SIZE; render(); return; }
        if (t.dataset.copy) { navigator.clipboard?.writeText(t.dataset.copy); t.textContent = 'Copied'; return; }
        if (t.dataset.toggle) {
            const id = t.dataset.toggle;
            if (ui.open.has(id)) ui.open.delete(id); else ui.open.add(id);
            renderList();
            return;
        }
        const act = t.dataset.act;
        if (act === 'more') { ui.shown += PAGE_SIZE; renderList(); }
        if (act === 'folder') window.vantageDesktop.openLogFolder();
        if (act === 'export') {
            const data = await getLogs();
            const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), app: window.vantageDesktop?.version || 'web', ...data }, null, 2)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `vantage-logs-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        }
        if (act === 'clear') {
            const what = ui.tab === 'activity' ? 'the Activity log' : 'the Errors log';
            if (confirm(`Clear ${what} in the app? The copy in the log files on this Mac is kept.`)) { await clearLogs(ui.tab); refresh(); }
        }
    });
    $('.logs-search').addEventListener('input', (e) => { ui.q = e.target.value.trim(); ui.shown = PAGE_SIZE; renderList(); });

    // Live updates while generations run; stop when the page is left.
    let pending = null;
    const off = onLogsChange(() => {
        if (!root.isConnected) { off(); return; }
        clearTimeout(pending);
        pending = setTimeout(refresh, 250);
    });

    refresh();
    return root;
}
