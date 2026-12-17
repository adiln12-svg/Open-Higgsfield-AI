// "Update available" bar for the Mac app. Does nothing on the website.
// The Mac app (electron/updater.cjs) tells the page about new versions
// through window.vantageDesktop; this shows the bar and its progress.
export function installDesktopUpdates() {
    const api = window.vantageDesktop;
    if (!api) return;

    let bar = null;
    let dismissed = '';

    const close = () => { if (bar) { bar.remove(); bar = null; } };

    function render(s) {
        if (s.status === 'none') return close();
        if (s.status === 'available' && s.version === dismissed && !s.manual) return;
        if (!bar) {
            bar = document.createElement('div');
            bar.className = 'update-bar';
            bar.setAttribute('role', 'status');
            document.body.appendChild(bar);
        }
        const v = `Vantage ${s.version}`;
        if (s.status === 'available') {
            bar.innerHTML = `
                <div class="update-bar__text"><span class="update-bar__eyebrow">Update available</span><span>${v} is ready to install.</span></div>
                <div class="update-bar__actions">
                    <button type="button" class="update-bar__later">Later</button>
                    <button type="button" class="update-bar__go">Update</button>
                </div>`;
            bar.querySelector('.update-bar__later').onclick = () => { dismissed = s.version; close(); };
            bar.querySelector('.update-bar__go').onclick = () => api.installUpdate();
        } else if (s.status === 'downloading') {
            const pct = Math.max(0, Math.min(100, Number(s.progress) || 0));
            bar.innerHTML = `
                <div class="update-bar__text"><span class="update-bar__eyebrow">Updating</span><span>Downloading ${v}… ${pct}%</span>${s.detail ? `<span class="update-bar__detail"></span>` : ''}</div>
                <div class="update-bar__track"><div class="update-bar__fill" style="width:${pct}%"></div></div>`;
            const d = bar.querySelector('.update-bar__detail');
            if (d) d.textContent = s.detail;
        } else if (s.status === 'installing') {
            bar.innerHTML = `
                <div class="update-bar__text"><span class="update-bar__eyebrow">Updating</span><span>Installing — Vantage will close and reopen in a moment.</span></div>`;
        } else if (s.status === 'error') {
            bar.innerHTML = `
                <div class="update-bar__text"><span class="update-bar__eyebrow">Update</span><span class="update-bar__msg"></span></div>
                <div class="update-bar__actions">
                    <button type="button" class="update-bar__later">Close</button>
                    <button type="button" class="update-bar__go">Try again</button>
                    <button type="button" class="update-bar__link">Download manually</button>
                </div>`;
            bar.querySelector('.update-bar__msg').textContent = s.message || 'Update failed.';
            bar.querySelector('.update-bar__later').onclick = close;
            bar.querySelector('.update-bar__go').onclick = () => api.installUpdate();
            bar.querySelector('.update-bar__link').onclick = () => api.openReleasePage();
        }
    }

    api.onUpdate(render);
}
