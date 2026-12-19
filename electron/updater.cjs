// One-click updates for the Vantage Mac app.
//
// Every build on GitHub publishes the app plus a small latest.json on the
// repository's Releases page (release "mac-latest"). This file:
//   1. checks latest.json shortly after launch and every few hours,
//   2. tells the page when a newer version exists (the page shows a bar),
//   3. on "Update": downloads the zip for this Mac's chip, checks its
//      fingerprint (sha256) against latest.json, unpacks it, and hands over
//      to a tiny script that swaps the old app for the new one once Vantage
//      has quit, then reopens it.
// Files only ever come from this repository's own Releases page.
const { app, ipcMain, dialog, net, shell } = require('electron');
const path = require('path');
// original-fs: Electron's plain file access. The normal one treats .asar files
// (the app's own code archive) as folders, which breaks copying and replacing them.
const fs = (() => { try { return require('original-fs'); } catch { return require('fs'); } })();
const os = require('os');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { reportError } = require('./logfiles.cjs');
const { quickUpdate } = require('./quickupdate.cjs');

const mb = (n) => `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`;

const RELEASE_BASE = 'https://github.com/adiln12-svg/Open-Higgsfield-AI/releases/download/mac-latest';
const RELEASE_PAGE = 'https://github.com/adiln12-svg/Open-Higgsfield-AI/releases/tag/mac-latest';
// For testing only: a different feed when running from source (never in the installed app).
const FEED_BASE = (!app.isPackaged && process.env.VANTAGE_UPDATE_FEED) || RELEASE_BASE;
const FIRST_CHECK_MS = 5000;
const CHECK_EVERY_MS = 30 * 60 * 1000;
const FOCUS_RECHECK_MS = 10 * 60 * 1000; // also check on returning to the app, at most this often
const ZIP_NAME = /^Vantage-mac-[A-Za-z-]+\.zip$/;

let getWindow = () => null;
let origin = '';
let latest = null;      // parsed latest.json when it is newer than this app
let state = { status: 'none', current: app.getVersion() };
let busy = false;
let lastCheck = 0;

function newer(a, b) {
    const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
    }
    return false;
}

function setState(next) {
    state = { current: app.getVersion(), ...next };
    const win = getWindow();
    if (win && !win.isDestroyed()) win.webContents.send('update:state', state);
}

function fileForThisMac(info) {
    const key = process.arch === 'arm64' ? 'arm64' : 'x64';
    const file = info && info.files && info.files[key];
    if (!file || !ZIP_NAME.test(file.name || '') || !/^[a-f0-9]{64}$/.test(file.sha256 || '')) return null;
    return file;
}

async function check({ manual = false } = {}) {
    if (busy) return;
    lastCheck = Date.now();
    let info;
    try {
        const res = await net.fetch(`${FEED_BASE}/latest.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`the update server answered ${res.status}`);
        info = await res.json();
    } catch (e) {
        reportError('Updates', `Could not check for updates: ${e.message}`, { feed: FEED_BASE }, 'warning');
        if (manual) dialog.showMessageBox({ type: 'warning', message: 'Could not check for updates', detail: `Check your internet connection and try again.\n(${e.message})` });
        return;
    }
    if (info && newer(info.version, app.getVersion()) && fileForThisMac(info)) {
        latest = info;
        setState({ status: 'available', version: info.version, manual });
    } else if (manual) {
        dialog.showMessageBox({ type: 'info', message: 'Vantage is up to date', detail: `You have the latest version (${app.getVersion()}).` });
    }
}

function run(cmd, args) {
    return new Promise((resolve, reject) => {
        execFile(cmd, args, (err, _out, stderr) => (err ? reject(new Error(stderr || err.message)) : resolve()));
    });
}

// Where this app lives, e.g. /Applications/Vantage.app, and whether it can be replaced.
function currentBundle() {
    const bundle = path.resolve(app.getPath('exe'), '..', '..', '..');
    if (!bundle.endsWith('.app')) throw new Error('This copy of Vantage is not a Mac app bundle, so it cannot update itself.');
    if (bundle.includes('/AppTranslocation/')) throw new Error('Move Vantage into your Applications folder first, then open it from there.');
    try {
        fs.accessSync(path.dirname(bundle), fs.constants.W_OK);
        fs.accessSync(bundle, fs.constants.W_OK);
    } catch {
        throw new Error('Vantage is not allowed to replace itself where it is installed.');
    }
    return bundle;
}

const RETRIES = 6;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Downloads the full zip. If the connection drops (it happens on big
// downloads), it picks up where it stopped instead of starting over.
async function download(url, dest, expected) {
    const hash = crypto.createHash('sha256');
    const out = fs.createWriteStream(dest);
    let got = 0;
    let total = expected.size || 0;
    let lastPct = -1;
    let stopTimer = () => {};
    for (let attempt = 0; ; attempt++) {
        try {
            // A connection that goes quiet for 30s is dropped and resumed.
            const ctl = new AbortController();
            let timer;
            const arm = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), 30000); };
            arm();
            stopTimer = () => clearTimeout(timer);
            const res = await net.fetch(url, { cache: 'no-store', signal: ctl.signal, headers: got ? { Range: `bytes=${got}-` } : {} }).catch((e) => { throw ctl.signal.aborted ? new Error('connection stalled') : e; });
            if (got && res.status !== 206) throw Object.assign(new Error(`could not resume the download (${res.status})`), { fatal: true });
            if (!res.ok || !res.body) throw new Error(`download failed (${res.status})`);
            if (!got) total = Number(res.headers.get('content-length')) || total;
            const reader = res.body.getReader();
            for (;;) {
                arm();
                const { done, value } = await reader.read().catch((e) => { throw ctl.signal.aborted ? new Error('connection stalled') : e; });
                if (done) break;
                hash.update(value);
                got += value.length;
                if (!out.write(value)) await new Promise((r) => out.once('drain', r));
                const pct = total ? Math.min(99, Math.floor((got / total) * 100)) : 0;
                if (pct !== lastPct) { lastPct = pct; setState({ status: 'downloading', version: latest.version, progress: pct, detail: total ? `${mb(got)} of ${mb(total)}` : '' }); }
            }
            stopTimer();
            if (total && got < total) throw new Error(`connection closed early (${mb(got)} of ${mb(total)})`);
            break;
        } catch (e) {
            stopTimer();
            if (e.fatal || attempt >= RETRIES) { out.destroy(); throw e; }
            reportError('Updates', `Download interrupted, resuming: ${e.message}`, { got, total, attempt: attempt + 1 }, 'warning');
            setState({ status: 'downloading', version: latest.version, progress: lastPct < 0 ? 0 : lastPct, detail: `Connection dropped — resuming from ${mb(got)}…` });
            await sleep(1500 * (attempt + 1));
        }
    }
    await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
    if (hash.digest('hex') !== expected.sha256) throw new Error('the download was damaged (fingerprint did not match). Please try again.');
}

const SWAP_SCRIPT = `#!/bin/sh
# Replaces Vantage with the new version once the running copy has quit, then reopens it.
PID="$1"; BUNDLE="$2"; NEW="$3"; WORK="$4"; LOG="$5"
exec >>"$LOG" 2>&1
echo "$(date) updating $BUNDLE"
i=0
while kill -0 "$PID" 2>/dev/null; do
  i=$((i+1)); [ "$i" -gt 300 ] && { echo "Vantage did not quit; update cancelled"; exit 1; }
  sleep 0.2
done
rm -rf "$BUNDLE.old-version"
if mv "$BUNDLE" "$BUNDLE.old-version"; then
  if mv "$NEW" "$BUNDLE"; then
    rm -rf "$BUNDLE.old-version"
    echo "updated"
  else
    echo "could not move the new version in; putting the old one back"
    rm -rf "$BUNDLE"; mv "$BUNDLE.old-version" "$BUNDLE"
  fi
fi
xattr -dr com.apple.quarantine "$BUNDLE" 2>/dev/null
# make the Mac notice a new icon
touch "$BUNDLE"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$BUNDLE" 2>/dev/null
rm -rf "$WORK"
open "$BUNDLE"
`;

async function install() {
    if (busy || !latest) return;
    busy = true;
    const file = fileForThisMac(latest);
    let work = '';
    try {
        if (process.platform !== 'darwin') throw new Error('updating in place only works on a Mac.');
        const bundle = currentBundle();
        work = fs.mkdtempSync(path.join(os.tmpdir(), 'vantage-update-'));
        const url = `${FEED_BASE}/${file.name}`;
        const stage = path.join(work, 'new');
        const fresh = path.join(stage, 'Vantage.app');
        fs.mkdirSync(stage);
        setState({ status: 'downloading', version: latest.version, progress: 0, detail: 'Checking what changed…' });

        // Fast way first: copy the installed app and download only the changed files.
        let quick = null;
        try {
            await run('/usr/bin/ditto', [bundle, fresh]);
            quick = await quickUpdate({
                url, zipSize: file.size, staged: fresh,
                onStall: (why) => reportError('Updates', `Quick update: ${why}, retrying that piece`, null, 'warning'),
                onProgress: (done, total) => setState({
                    status: 'downloading', version: latest.version,
                    progress: total ? Math.min(99, Math.floor((done / total) * 100)) : 99,
                    detail: `${mb(done)} of ${mb(total)} (only what changed)`,
                }),
            });
        } catch (e) {
            reportError('Updates', `Quick update was not possible, downloading the full app instead: ${e.message}`, null, 'warning');
            fs.rmSync(fresh, { recursive: true, force: true });
        }

        // Otherwise the whole app, as one zip, checked against its fingerprint.
        if (!quick) {
            const zip = path.join(work, file.name);
            setState({ status: 'downloading', version: latest.version, progress: 0 });
            await download(url, zip, file);
            setState({ status: 'installing', version: latest.version });
            await run('/usr/bin/ditto', ['-x', '-k', zip, stage]);
            fs.rmSync(zip, { force: true });
        }
        setState({ status: 'installing', version: latest.version });
        if (!fs.existsSync(path.join(fresh, 'Contents', 'MacOS', 'Vantage'))) throw new Error('the downloaded app looks incomplete. Please try again.');

        const script = path.join(work, 'swap.sh');
        fs.writeFileSync(script, SWAP_SCRIPT, { mode: 0o755 });
        const log = path.join(os.homedir(), 'Library', 'Logs', 'Vantage-update.log');
        spawn('/bin/sh', [script, String(process.pid), bundle, fresh, work, log], { detached: true, stdio: 'ignore' }).unref();
        setTimeout(() => app.quit(), 600);
    } catch (e) {
        busy = false;
        if (work) fs.rmSync(work, { recursive: true, force: true });
        setState({ status: 'error', version: latest.version, message: `Update failed: ${e.message}` });
        reportError('Updates', `Update to ${latest.version} failed: ${e.message}`, { stack: e.stack });
    }
}

function fromApp(event) {
    const url = (event.senderFrame && event.senderFrame.url) || '';
    return url.startsWith(`${origin}/`);
}

function setupUpdater(opts) {
    getWindow = opts.getWindow;
    origin = opts.origin;
    ipcMain.on('update:ready', (event) => { if (fromApp(event)) event.sender.send('update:state', state); });
    ipcMain.handle('update:install', (event) => { if (fromApp(event)) install(); });
    ipcMain.handle('update:open-page', (event) => { if (fromApp(event)) shell.openExternal(RELEASE_PAGE); });
    setTimeout(() => check(), FIRST_CHECK_MS);
    setInterval(() => check(), CHECK_EVERY_MS);
    app.on('browser-window-focus', () => { if (Date.now() - lastCheck > FOCUS_RECHECK_MS) check(); });
}

module.exports = { setupUpdater, checkForUpdates: () => check({ manual: true }), newer };
