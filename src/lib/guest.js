// Guest preview: the site lock (netlify/edge-functions/site-lock.js) accepts
// an optional second password, GUEST_PASSWORD. Visitors who used it can look
// around, but uploading and generating are turned off, and the owner's kie.ai
// key is never used, even on a device where it is saved.
let role = 'owner';

// Asks the lock which password opened the site. Without the lock (local
// development) there is no status endpoint, and the visitor counts as owner.
export async function loadRole() {
    try {
        const res = await fetch('/__lock-status', { credentials: 'same-origin', cache: 'no-store' });
        const data = res.ok ? await res.json() : null;
        role = data?.role === 'guest' ? 'guest' : 'owner';
    } catch {
        role = 'owner';
    }
    return role;
}

export const isGuest = () => role === 'guest';

// The kie.ai key to use: none at all for guests.
export function getKieKey() {
    return isGuest() ? '' : (localStorage.getItem('kie_key') || '');
}

export const GUEST_MESSAGE = 'Guest preview — you can look around, but uploading and generating are turned off.';
