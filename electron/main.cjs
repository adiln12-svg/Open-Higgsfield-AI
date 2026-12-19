// Vantage desktop app (macOS). Runs the same app as the website, from the
// built files in dist/, on this Mac only, with no Netlify in between.
//
// The page is served from app://vantage/ (not file://), so it behaves like
// the website: absolute paths such as /assets/... work, localStorage keeps
// your key and history between launches, and web security stays on.
// Two things the website's Netlify edge functions did are done here instead:
//   /download-media  fetches a result file for the page (used when kie.ai's
//                    file host can't be reached directly, and for downloads)
//   /__lock          the website's "re-lock"; here it just reopens the app
const { app, BrowserWindow, Menu, protocol, net, shell, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { setupUpdater, checkForUpdates } = require('./updater.cjs');
const { setupLogFiles, reportError } = require('./logfiles.cjs');
const { setupLibrary, serveLibraryFile } = require('./library.cjs');

// Anything that goes wrong in the app itself ends up in the Errors log.
process.on('uncaughtException', (e) => reportError('Mac app', e.message, { stack: e.stack }));
process.on('unhandledRejection', (e) => reportError('Mac app', e?.message || String(e), { stack: e?.stack }));

const SCHEME = 'app';
const HOST = 'vantage';
const ORIGIN = `${SCHEME}://${HOST}`;
const DIST = path.join(__dirname, '..', 'dist');

protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// Only one copy of the app at a time.
if (!app.requestSingleInstanceLock()) app.quit();

function safeName(value, contentType) {
    let name = String(value || 'vantage-result').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 120);
    if (!name.includes('.')) {
        if (String(contentType).includes('video')) name += '.mp4';
        else if (String(contentType).includes('jpeg')) name += '.jpg';
        else if (String(contentType).includes('webp')) name += '.webp';
        else name += '.png';
    }
    return name || 'vantage-result';
}

async function downloadMedia(url) {
    let source;
    try { source = new URL(url.searchParams.get('url') || ''); } catch { return new Response('Invalid media URL', { status: 400 }); }
    // Only public web files, never this computer or the local network.
    const host = source.hostname.toLowerCase();
    const isPrivate = host === 'localhost' || host.endsWith('.local') || /^(127|0|10)\./.test(host)
        || /^169\.254\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host.includes(':');
    if (!['https:', 'http:'].includes(source.protocol) || isPrivate) return new Response('Media host is not allowed', { status: 400 });
    let upstream;
    try {
        upstream = await net.fetch(source.toString(), { headers: { 'User-Agent': 'Vantage-Desktop/1.0' } });
    } catch (e) {
        reportError('Media download', `Could not fetch a result file: ${e.message}`, { url: source.toString() });
        return new Response(`Could not fetch media: ${e.message}`, { status: 502 });
    }
    if (!upstream.ok || !upstream.body) {
        // 403/404/410: kie.ai has deleted an old file; expected, not an error.
        if (![403, 404, 410].includes(upstream.status)) reportError('Media download', `Result file fetch failed (${upstream.status})`, { url: source.toString() });
        return new Response(`Media fetch failed (${upstream.status})`, { status: 502 });
    }
    const type = upstream.headers.get('content-type') || 'application/octet-stream';
    const headers = new Headers({
        'Content-Type': type,
        'Content-Disposition': `attachment; filename="${safeName(url.searchParams.get('name'), type)}"`,
        'Cache-Control': 'no-store',
    });
    const len = upstream.headers.get('content-length');
    if (len) headers.set('Content-Length', len);
    return new Response(upstream.body, { status: 200, headers });
}

function serveFile(pathname) {
    // Resolve inside dist/ only; anything unknown gets the app (index.html),
    // just like the website's "/* -> /index.html" rule.
    const rel = decodeURIComponent(pathname).replace(/^\/+/, '');
    let file = path.normalize(path.join(DIST, rel));
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
    return net.fetch(pathToFileURL(file).toString());
}

function registerAppProtocol() {
    protocol.handle(SCHEME, async (request) => {
        const url = new URL(request.url);
        if (url.host !== HOST) return new Response('Not found', { status: 404 });
        if (url.pathname === '/download-media') return downloadMedia(url);
        if (url.pathname.startsWith('/library-file/')) return serveLibraryFile(url.pathname.slice('/library-file/'.length), request);
        // Website-only endpoints: the lock and the old content-factory backend.
        if (url.pathname === '/__lock-status' || url.pathname.startsWith('/.netlify/')) return new Response('Not found', { status: 404 });
        if (url.pathname === '/__lock') return Response.redirect(`${ORIGIN}/`, 303);
        return serveFile(url.pathname);
    });
}

let mainWindow = null;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 1024,
        minHeight: 640,
        title: 'Vantage',
        backgroundColor: '#060606',
        show: false,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            spellcheck: true,
            preload: path.join(__dirname, 'preload.cjs'),
        },
    });

    mainWindow.loadURL(`${ORIGIN}/`);
    mainWindow.once('ready-to-show', () => mainWindow.show());
    mainWindow.webContents.on('render-process-gone', (_e, details) => reportError('Mac app', `The app page stopped unexpectedly (${details.reason})`, details));
    mainWindow.webContents.on('did-fail-load', (_e, code, desc, url, isMain) => { if (isMain) reportError('Mac app', `The app page failed to load: ${desc} (${code})`, { url }); });
    mainWindow.on('closed', () => { mainWindow = null; });

    // Links that open a new window (e.g. "Get an API key at kie.ai") go to
    // the normal web browser; the app window itself never leaves the app.
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https?:\/\//.test(url)) shell.openExternal(url);
        return { action: 'deny' };
    });
    mainWindow.webContents.on('will-navigate', (event, url) => {
        if (!url.startsWith(`${ORIGIN}/`)) {
            event.preventDefault();
            if (/^https?:\/\//.test(url)) shell.openExternal(url);
        }
    });
}

function buildMenu() {
    // Standard Mac menus, so Copy/Paste (e.g. pasting your API key), Undo,
    // zoom and full screen work with the usual shortcuts.
    Menu.setApplicationMenu(Menu.buildFromTemplate([
        {
            label: app.name,
            submenu: [
                { role: 'about' },
                { label: 'Check for Updates…', click: () => checkForUpdates() },
                { type: 'separator' },
                { role: 'services' },
                { type: 'separator' },
                { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
                { type: 'separator' },
                { role: 'quit' },
            ],
        },
        { role: 'editMenu' },
        {
            label: 'View',
            submenu: [
                { role: 'reload' }, { role: 'forceReload' }, { type: 'separator' },
                { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' },
                { role: 'togglefullscreen' },
            ],
        },
        { role: 'windowMenu' },
    ]));
}

app.on('second-instance', () => {
    if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); }
});

// macOS keeps its own saved copy of each app's icon and does not notice when
// an update brings a new one. Show the current icon in the Dock right away,
// and once per version ask the Mac to look at the app again so Finder and
// Launchpad pick it up too.
function refreshMacIcon() {
    if (process.platform !== 'darwin') return;
    try { app.dock.setIcon(path.join(__dirname, 'dock-icon.png')); } catch { /* keep the bundle's icon */ }
    if (!app.isPackaged) return;
    try {
        const marker = path.join(app.getPath('userData'), 'icon-version');
        const version = app.getVersion();
        let seen = '';
        try { seen = fs.readFileSync(marker, 'utf8').trim(); } catch { /* first run */ }
        if (seen === version) return;
        const bundle = path.resolve(process.execPath, '..', '..', '..');
        if (!bundle.endsWith('.app')) return;
        const now = new Date();
        fs.utimesSync(bundle, now, now);
        const lsregister = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister';
        require('child_process').execFile(lsregister, ['-f', bundle], () => {});
        fs.writeFileSync(marker, version);
    } catch (e) {
        reportError('Updates', `Could not refresh the app icon: ${e.message}`, null, 'warning');
    }
}

app.whenReady().then(() => {
    registerAppProtocol();
    refreshMacIcon();
    // Camera, microphone and location are never needed; refuse them.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'clipboard-sanitized-write'));
    buildMenu();
    createWindow();
    setupLogFiles({ getWindow: () => mainWindow, origin: ORIGIN });
    setupLibrary({ origin: ORIGIN, report: reportError });
    setupUpdater({ getWindow: () => mainWindow, origin: ORIGIN });
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
