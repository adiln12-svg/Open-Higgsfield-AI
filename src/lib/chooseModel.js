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
