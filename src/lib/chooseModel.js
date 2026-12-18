// The studios never pick a model for you. If you press Generate without one,
// this opens the model menu and shows a short reminder.
let toastTimer = null;

export function askForModel(modelBtn) {
    let toast = document.querySelector('.choose-model-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.className = 'guest-toast choose-model-toast';
        toast.setAttribute('role', 'status');
        document.body.appendChild(toast);
    }
    toast.textContent = 'Choose a model first — pick one from the menu.';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.remove(), 3500);
    modelBtn?.classList.add('needs-choice', 'nudge');
    setTimeout(() => modelBtn?.classList.remove('nudge'), 700);
    // Open the model menu (its own click handler toggles it).
    if (modelBtn) setTimeout(() => modelBtn.click(), 0);
}

// "Use this prompt" from the Library: the studio opens with the prompt typed
// in and the same model chosen.
const PREFILL_KEY = 'vantage_prefill';
export function setPrefill(studio, prompt, model) {
    try { sessionStorage.setItem(PREFILL_KEY, JSON.stringify({ studio, prompt: prompt || '', model: model || '' })); } catch { /* ignore */ }
}
export function takePrefill(studio) {
    try {
        const v = JSON.parse(sessionStorage.getItem(PREFILL_KEY) || 'null');
        if (!v || v.studio !== studio) return null;
        sessionStorage.removeItem(PREFILL_KEY);
        return v;
    } catch { return null; }
}
