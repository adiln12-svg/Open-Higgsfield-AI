// Log files for the Mac app, in ~/Library/Application Support/Vantage/logs/:
//   activity.jsonl  every generation and each change to it (one JSON per line)
//   errors.jsonl    every error from the page and from the app itself
// Files roll over to *.1.jsonl at 20 MB, so they never grow without limit.
const { app, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_ENTRY = 200 * 1024;
const KINDS = new Set(['activity', 'errors']);
let getWindow = () => null;

const dir = () => path.join(app.getPath('userData'), 'logs');

function append(kind, entry) {
    if (!KINDS.has(kind)) return;
    try {
        let line = JSON.stringify({ ...entry, logged: new Date().toISOString() });
        if (line.length > MAX_ENTRY) line = JSON.stringify({ id: entry?.id, time: entry?.time, truncated: line.slice(0, MAX_ENTRY) });
        fs.mkdirSync(dir(), { recursive: true });
        const file = path.join(dir(), `${kind}.jsonl`);
        try {
            if (fs.statSync(file).size > MAX_BYTES) fs.renameSync(file, path.join(dir(), `${kind}.1.jsonl`));
        } catch { /* no file yet */ }
        fs.appendFileSync(file, line + '\n');
    } catch (e) {
        console.error('[Vantage] could not write log:', e.message);
    }
}

/** An error in the app itself: saved to errors.jsonl and shown on the Logs page. */
function reportError(source, message, detail = null, level = 'error') {
    const entry = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        time: new Date().toISOString(),
        level, source, message: String(message || 'Unknown error').slice(0, 4000), detail,
        version: app.getVersion(),
    };
    append('errors', entry);
    const win = getWindow();
    if (win && !win.isDestroyed()) win.webContents.send('log:main-error', entry);
}

function setupLogFiles(opts) {
    getWindow = opts.getWindow;
    const fromApp = (event) => ((event.senderFrame && event.senderFrame.url) || '').startsWith(`${opts.origin}/`);
    ipcMain.on('app:version', (event) => { event.returnValue = app.getVersion(); });
    ipcMain.on('log:write', (event, kind, entry) => { if (fromApp(event) && entry && typeof entry === 'object') append(kind, entry); });
    ipcMain.handle('log:open-folder', (event) => {
        if (!fromApp(event)) return;
        fs.mkdirSync(dir(), { recursive: true });
        return shell.openPath(dir());
    });
}

module.exports = { setupLogFiles, reportError };
