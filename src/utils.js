// Shared utilities for Flowtick extension

/**
 * Get or generate a persistent userId for sync
 */
export async function getUserId() {
    const data = await chrome.storage.sync.get(['userId']);
    if (data.userId) return data.userId;

    const newId = 'user_' + Math.random().toString(36).substr(2, 9);
    await chrome.storage.sync.set({ userId: newId });
    return newId;
}

/**
 * Clean Webflow project names by removing suffixes
 */
export function cleanProjectName(title) {
    if (!title) return 'Unknown Project';

    let name = title.replace(/^Webflow - /i, '').replace(/ - Webflow$/i, '').trim();

    const suffixes = [
        ' - Settings',
        ' - Publishing',
        ' - Custom code',
        ' - Editor',
        ' - Designer',
        ' - Overview'
    ];

    for (const suffix of suffixes) {
        if (name.endsWith(suffix)) {
            name = name.slice(0, -suffix.length);
            break;
        }
    }

    return name.trim();
}

/**
 * Generate SHA-256 hash of a string
 */
export async function hashString(message) {
    if (!message) return null;
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
