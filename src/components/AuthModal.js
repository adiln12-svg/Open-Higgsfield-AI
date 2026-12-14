
import { isGuest, GUEST_MESSAGE } from '../lib/guest.js';

export function AuthModal(onSuccess) {
    // Guests never get to enter a key: everything that needs one ends here.
    if (isGuest()) { guestNotice(); return null; }

    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-md px-6';

    const modal = document.createElement('div');
    modal.className = 'studio-bar auth-card w-full max-w-md p-8 md:p-10 animate-fade-in-up';

    modal.innerHTML = `
        <div class="flex flex-col items-center text-center mb-8">
            <span class="eyebrow mb-6">One-time setup</span>
            <h2 class="display text-white mb-3" style="font-size:44px">Connect your <span class="serif-i">key</span></h2>
            <p class="lede text-sm">Paste your Kie.ai API key to start creating. It stays in this browser only.</p>
        </div>

        <div class="space-y-6">
            <div class="space-y-2">
                <label class="text-[10px] font-bold text-muted uppercase tracking-widest ml-1">Your API Key</label>
                <input 
                    type="password" 
                    id="kie-key-input"
                    placeholder="Enter your Kie.ai API key..."
                    class="w-full bg-black/40 border border-white/10 rounded-full px-6 py-4 text-white placeholder:text-muted focus:outline-none focus:border-primary/50 transition-colors shadow-inner"
                >
            </div>

            <div class="flex flex-col gap-3">
                <button id="save-key-btn" class="cta-generate w-full flex items-center justify-between">Open the studio<span class="cta-arrow">↗</span></button>
                <a href="https://kie.ai/api-key" target="_blank" class="text-center text-xs text-white/40 hover:text-white transition-colors py-2">
                    Get an API Key at kie.ai →
                </a>
            </div>
        </div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const input = modal.querySelector('#kie-key-input');
    const btn = modal.querySelector('#save-key-btn');

    btn.onclick = () => {
        const key = input.value.trim();
        if (key) {
            localStorage.setItem('kie_key', key);
            document.body.removeChild(overlay);
            if (onSuccess) onSuccess();
        } else {
            input.classList.add('border-red-500/50');
            setTimeout(() => input.classList.remove('border-red-500/50'), 2000);
        }
    };


    return overlay;
}

// Small toast shown to guests when they try to upload or generate.
function guestNotice() {
    document.querySelector('.guest-toast')?.remove();
    const toast = document.createElement('div');
    toast.className = 'guest-toast';
    toast.setAttribute('role', 'status');
    toast.textContent = GUEST_MESSAGE;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 4500);
}
