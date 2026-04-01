// Webflow Time Tracker - Background Service Worker

const IDLE_DETECTION_INTERVAL = 60; // seconds

// Initialize idle detection
chrome.idle.setDetectionInterval(IDLE_DETECTION_INTERVAL);

// --- Convex Setup ---
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { getUserId, cleanProjectName, hashString } from "./utils";

const convexUrl = import.meta.env.VITE_CONVEX_URL || 'https://canny-leopard-296.convex.cloud';
console.log("Initializing Convex with URL:", convexUrl);

let convex;
try {
    if (!convexUrl) {
        throw new Error("VITE_CONVEX_URL is not defined");
    }
    convex = new ConvexHttpClient(convexUrl);
    console.log("Convex client initialized successfully");
} catch (e) {
    console.error("Failed to initialize Convex client:", e);
}


// --- State Management Helpers ---

// Get current tracking session from memory (session storage)
async function getSession() {
    const result = await chrome.storage.session.get(['session']);
    return result.session || { isTracking: false, startTime: null, tabId: null, projectName: null, siteId: null };
}

// Set tracking session
async function setSession(session) {
    await chrome.storage.session.set({ session });
    // Update badge
    if (session.isTracking) {
        chrome.action.setBadgeText({ text: 'ON' });
        chrome.action.setBadgeBackgroundColor({ color: '#4353ff' }); // Webflow blue-ish
    } else {
        chrome.action.setBadgeText({ text: '' });
    }
}


// --- Time Saving Logic ---

// Save the accumulated time to local storage
async function saveTime(session) {
    if (!session.isTracking || !session.startTime) return;

    const now = Date.now();
    const duration = now - session.startTime;

    if (duration < 1000) return; // Ignore very short durations

    const data = await chrome.storage.local.get(['totalStats']);
    let totalStats = data.totalStats || { total: 0, projects: {} };

    // Migrate from old dailyStats format if needed
    if (!data.totalStats) {
        const oldData = await chrome.storage.local.get(['dailyStats']);
        if (oldData.dailyStats) {
            // Sum up all daily stats into totalStats
            for (const day of Object.values(oldData.dailyStats)) {
                if (typeof day === 'number') {
                    totalStats.total += day;
                } else if (day && typeof day.total === 'number') {
                    totalStats.total += day.total;
                    if (day.projects) {
                        for (const [projName, projTime] of Object.entries(day.projects)) {
                            totalStats.projects[projName] = (totalStats.projects[projName] || 0) + projTime;
                        }
                    }
                }
            }
        }
    }

    // Update total
    totalStats.total = (totalStats.total || 0) + duration;

    // Update project specific time
    const projectKey = session.siteId || session.projectName || 'Unknown Project';
    if (!totalStats.projects) totalStats.projects = {};

    totalStats.projects[projectKey] = (totalStats.projects[projectKey] || 0) + duration;

    // Update metadata mapping for siteId -> Name if applicable
    if (session.siteId) {
        const meta = await chrome.storage.local.get(['projectMeta']);
        const projectMeta = meta.projectMeta || {};
        projectMeta[session.siteId] = session.projectName;
        await chrome.storage.local.set({ projectMeta });
    }

    await chrome.storage.local.set({ totalStats });

    // Save session data with timestamp for filtering
    const sessionsData = await chrome.storage.local.get(['projectSessions']);
    let projectSessions = sessionsData.projectSessions || [];

    // Add new session entry
    projectSessions.push({
        projectId: projectKey,
        duration: duration,
        timestamp: now
    });

    // Keep only last 1000 sessions to prevent storage bloat
    if (projectSessions.length > 1000) {
        projectSessions = projectSessions.slice(-1000);
    }

    await chrome.storage.local.set({ projectSessions });

    // Sync to Convex
    if (convex) {
        try {
            const userId = await getUserId();
            const cleanedName = session.projectName || 'Unknown Project';
            await convex.mutation(api.tracker.syncTime, {
                siteId: session.siteId || await hashString('fallback-' + cleanedName),
                projectName: cleanedName,
                durationMs: duration,
                userId: userId
            });
            console.log('Synced to Convex');
        } catch (err) {
            console.error('Failed to sync to Convex:', err);
        }
    } else {
        console.warn('Convex client not initialized, skipping sync');
    }

    console.log(`Saved ${duration}ms. Project: ${projectKey}. Total: ${totalStats.total}`);
}

// --- Tracking Control ---

async function startTracking(tabId) {
    const session = await getSession();

    // Get the current tab info to extract title
    let tab;
    try {
        tab = await chrome.tabs.get(tabId);
    } catch (e) {
        return; // Tab might be closed
    }

    const currentProjectName = cleanProjectName(tab.title);
    let siteId = null;

    try {
        const results = await chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: () => {
                const html = document.documentElement.innerHTML;
                // Check for encoded pattern first
                let match = html.match(/&quot;siteId&quot;:&quot;([a-f0-9]+)/);
                if (match) return match[1];
                // Check for standard JSON pattern
                match = html.match(/"siteId":"([a-f0-9]+)"/);
                return match ? match[1] : null;
            }
        });
        if (results && results[0] && results[0].result) {
            const rawSiteId = results[0].result;
            if (rawSiteId) {
                siteId = await hashString(rawSiteId);
            }
        }
    } catch (e) {
        console.log('Site ID extraction/hashing failed, falling back to name', e);
    }

    // Determine uniqueness key
    const currentKey = siteId || currentProjectName;
    const sessionKey = session.siteId || session.projectName;

    // If already tracking this tab AND same project (by ID or name), do nothing
    if (session.isTracking && session.tabId === tabId && sessionKey === currentKey) return;

    // If tracking another tab OR same tab but different project, stop it first
    if (session.isTracking) {
        await stopTracking();
    }

    const now = Date.now();
    await setSession({
        isTracking: true,
        startTime: now,
        tabId: tabId,
        projectName: currentProjectName,
        siteId: siteId
    });

    // Update metadata immediately so the UI reflects the latest name
    if (siteId) {
        const meta = await chrome.storage.local.get(['projectMeta']);
        const projectMeta = meta.projectMeta || {};
        if (projectMeta[siteId] !== currentProjectName) {
            projectMeta[siteId] = currentProjectName;
            await chrome.storage.local.set({ projectMeta });
        }
    }

    console.log('Started tracking tab:', tabId, 'Project:', currentProjectName, 'ID:', siteId);
}

async function stopTracking() {
    const session = await getSession();
    if (!session.isTracking) return;

    await saveTime(session);
    await setSession({
        isTracking: false,
        startTime: null,
        tabId: null,
        projectName: null,
        siteId: null
    });

    console.log('Stopped tracking');
}

// --- Matcher ---

function isWebflowDesigner(url) {
    if (!url) return false;

    // 1. Matches the Designer: webflow.com/design/site-name OR site-name.design.webflow.com
    const isDesigner = url.includes('webflow.com/design/') || url.includes('.design.webflow.com');

    // 2. Matches specific site dashboard/settings: webflow.com/dashboard/sites/site-name/*
    // This excludes the general dashboard: webflow.com/dashboard
    const isSiteDashboard = url.includes('webflow.com/dashboard/sites/');

    return isDesigner || isSiteDashboard;
}

// --- Event Listeners ---

// 1. Tab Activated (Switched to a tab)
chrome.tabs.onActivated.addListener(async (activeInfo) => {
    try {
        const tab = await chrome.tabs.get(activeInfo.tabId);
        if (isWebflowDesigner(tab.url)) {
            await startTracking(activeInfo.tabId);
        } else {
            await stopTracking();
        }
    } catch (err) {
        console.error('Error in onActivated:', err);
        await stopTracking(); // Safety stop
    }
});

// 2. Tab Updated (URL changed in current tab or TITLE changed)
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    // We care about URL changes OR Title changes (since title = project name)
    if (changeInfo.status === 'complete' || changeInfo.title) {
        const session = await getSession();

        // If the updated tab is the currently tracked one
        if (session.tabId === tabId) {
            if (!isWebflowDesigner(tab.url)) {
                // Navigated away from designer in same tab
                await stopTracking();
            } else {
                // Still in designer, but maybe project name changed?
                const newName = cleanProjectName(tab.title);
                if (session.projectName !== newName) {
                    console.log('Project name changed from', session.projectName, 'to', newName);
                    // Restart tracking with new name
                    await stopTracking();
                    await startTracking(tabId);
                }
            }
        } else if (tab.active && isWebflowDesigner(tab.url)) {
            // Navigated INTO designer in active tab (that wasn't tracked)
            await startTracking(tabId);
        }
    }
});

// 3. Tab Removed (Closed)
chrome.tabs.onRemoved.addListener(async (tabId) => {
    const session = await getSession();
    if (session.isTracking && session.tabId === tabId) {
        await stopTracking();
    }
});

// 4. Idle State Changed
chrome.idle.onStateChanged.addListener(async (state) => {
    console.log('Idle state changed:', state);
    if (state === 'idle' || state === 'locked') {
        await stopTracking();
    } else if (state === 'active') {
        // Check if we should resume
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs.length > 0 && isWebflowDesigner(tabs[0].url)) {
            await startTracking(tabs[0].id);
        }
    }
});

// 5. Windows Focus Changed (Switching apps)
chrome.windows.onFocusChanged.addListener(async (windowId) => {
    if (windowId === chrome.windows.WINDOW_ID_NONE) {
        // Chrome lost focus
        await stopTracking();
    } else {
        // Chrome got focus
        const tabs = await chrome.tabs.query({ active: true, windowId });
        if (tabs.length > 0 && isWebflowDesigner(tabs[0].url)) {
            await startTracking(tabs[0].id);
        }
    }
});
