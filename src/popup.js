import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { getUserId, cleanProjectName } from "./utils";

const convex = new ConvexHttpClient(import.meta.env.VITE_CONVEX_URL || 'https://canny-leopard-296.convex.cloud');

const elements = {
    hours: document.getElementById('hours'),
    minutes: document.getElementById('minutes'),
    seconds: document.getElementById('seconds'),
    statusBadge: document.getElementById('status-badge'),
    statusText: document.querySelector('.status-text'),
    syncBtn: document.getElementById('sync-btn'),
    projectsList: document.getElementById('projects-list'),
    dailyList: document.getElementById('daily-list')
};


function formatDuration(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return { h, m, s, totalSeconds };
}

// Update the UI with the time
function updateTimeDisplay(ms) {
    const { h, m, s } = formatDuration(ms);
    elements.hours.textContent = h.toString().padStart(2, '0');
    elements.minutes.textContent = m.toString().padStart(2, '0');
    elements.seconds.textContent = s.toString().padStart(2, '0');
}

// Update status
function updateStatus(isTracking) {
    if (isTracking) {
        elements.statusBadge.classList.add('active');
        elements.statusText.textContent = 'Tracking';
    } else {
        elements.statusBadge.classList.remove('active');
        elements.statusText.textContent = 'Idle';
    }
}

// Render projects list
function renderProjects(projectsMap, projectMeta = {}) {
    elements.projectsList.innerHTML = '';

    // Group and consolidate by cleaned name
    const consolidated = {};
    for (const [key, time] of Object.entries(projectsMap)) {
        const rawName = projectMeta[key] || key;
        const name = cleanProjectName(rawName);
        consolidated[name] = (consolidated[name] || 0) + time;
    }

    // Sort projects by time desc
    const sortedProjects = Object.entries(consolidated)
        .sort(([, timeA], [, timeB]) => timeB - timeA);

    if (sortedProjects.length === 0) {
        elements.projectsList.innerHTML = '<div class="empty-state">No projects tracked yet</div>';
        return;
    }

    sortedProjects.forEach(([name, time]) => {
        const { h, m, s } = formatDuration(time);
        const timeStr = `${h}h ${m}m ${s}s`;

        const div = document.createElement('div');
        div.className = 'project-item';
        div.innerHTML = `
            <div class="project-name" title="${name}">${name}</div>
            <div class="project-time">${timeStr}</div>
        `;
        elements.projectsList.appendChild(div);
    });
}

// Render daily breakdown
function renderDailyBreakdown(dailyData, projectMeta = {}) {
    elements.dailyList.innerHTML = '';

    if (!dailyData || Object.keys(dailyData).length === 0) {
        elements.dailyList.innerHTML = '<div class="empty-state">No daily data available yet</div>';
        return;
    }

    // Sort dates in descending order (most recent first)
    const sortedDates = Object.keys(dailyData).sort((a, b) => b.localeCompare(a));

    sortedDates.forEach(dateKey => {
        const projects = dailyData[dateKey];

        // Calculate total time for this day
        let dayTotal = 0;
        for (const time of Object.values(projects)) {
            dayTotal += time.duration || time;
        }

        const { h, m, s } = formatDuration(dayTotal);
        const timeStr = `${h}h ${m}m ${s}s`;

        // Format date nicely
        const date = new Date(dateKey + 'T00:00:00');
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        let dateLabel = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

        // Add relative labels
        const dateStr = date.toDateString();
        if (dateStr === today.toDateString()) {
            dateLabel = 'Today - ' + dateLabel;
        } else if (dateStr === yesterday.toDateString()) {
            dateLabel = 'Yesterday - ' + dateLabel;
        }

        // Create day container
        const dayDiv = document.createElement('div');
        dayDiv.className = 'day-item';

        const dayHeader = document.createElement('div');
        dayHeader.className = 'day-header';
        dayHeader.innerHTML = `
            <div class="day-date">${dateLabel}</div>
            <div class="day-total">${timeStr}</div>
        `;

        dayDiv.appendChild(dayHeader);

        // Add projects for this day
        const projectsContainer = document.createElement('div');
        projectsContainer.className = 'day-projects';

        // Sort projects by time
        const sortedProjects = Object.entries(projects)
            .sort(([, a], [, b]) => {
                const durA = a.duration || a;
                const durB = b.duration || b;
                return durB - durA;
            });

        sortedProjects.forEach(([siteId, data]) => {
            const duration = data.duration || data;
            const name = data.name || projectMeta[siteId] || siteId;
            const { h: ph, m: pm, s: ps } = formatDuration(duration);
            const projectTimeStr = `${ph}h ${pm}m ${ps}s`;

            const projectDiv = document.createElement('div');
            projectDiv.className = 'day-project-item';
            projectDiv.innerHTML = `
                <div class="day-project-name" title="${name}">${name}</div>
                <div class="day-project-time">${projectTimeStr}</div>
            `;
            projectsContainer.appendChild(projectDiv);
        });

        dayDiv.appendChild(projectsContainer);
        elements.dailyList.appendChild(dayDiv);
    });
}

// Main render loop
async function render() {
    const sessionData = await chrome.storage.session.get(['session']);
    const session = sessionData.session || { isTracking: false, startTime: null, projectName: null };

    const [localData, convexStats, dailyBreakdown] = await Promise.all([
        chrome.storage.local.get(['totalStats', 'projectMeta', 'userId']),
        // Fetch from Convex
        chrome.storage.sync.get(['userId']).then(async ({ userId }) => {
            if (!userId) return null;
            return convex.query(api.tracker.getProjectStats, { userId });
        }).catch(err => {
            console.error('Convex fetch failed', err);
            return null;
        }),
        // Fetch daily breakdown from Convex
        chrome.storage.sync.get(['userId']).then(async ({ userId }) => {
            if (!userId) return null;
            return convex.query(api.tracker.getDailyBreakdown, { userId });
        }).catch(err => {
            console.error('Convex daily breakdown fetch failed', err);
            return null;
        })
    ]);

    let totalData = localData.totalStats;
    const projectMeta = localData.projectMeta || {};

    // Use Convex stats if available, otherwise fall back to local (or empty)
    if (convexStats) {
        // Transform convexStats to match our internal structure
        // convexStats is { [siteId]: { duration, name } }
        let total = 0;
        const projects = {};
        for (const [siteId, data] of Object.entries(convexStats)) {
            total += data.duration;
            projects[siteId] = data.duration;
            // Update local meta if needed (optional, but good for UI consistency)
            if (data.name) projectMeta[siteId] = data.name;
        }
        totalData = { total, projects };
    }

    // Normalize data structure
    if (!totalData) {
        totalData = { total: 0, projects: {} };
    }



    // Deep copy so we don't mutate local state displayed
    let displayTotal = totalData.total;
    let displayProjects = { ...totalData.projects };

    // Add current session time if tracking
    if (session.isTracking && session.startTime) {
        const currentSessionDuration = Date.now() - session.startTime;
        displayTotal += currentSessionDuration;

        // Add to specific project
        // Use siteId if available, else projectName
        const currentKey = session.siteId || session.projectName || 'Unknown Project';
        displayProjects[currentKey] = (displayProjects[currentKey] || 0) + currentSessionDuration;
    }

    updateTimeDisplay(displayTotal);
    updateStatus(session.isTracking);
    renderProjects(displayProjects, projectMeta);
    renderDailyBreakdown(dailyBreakdown, projectMeta);
}

// Tab switching
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tabName = btn.dataset.tab;

        // Update active states
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));

        btn.classList.add('active');
        document.getElementById(`${tabName}-tab`).classList.add('active');
    });
});

// Initial render
render();

// Update every second (if open)
setInterval(render, 1000);



// Sync handler
elements.syncBtn.addEventListener('click', async () => {
    const originalText = elements.syncBtn.innerHTML;
    try {
        elements.syncBtn.disabled = true;
        elements.syncBtn.textContent = 'Syncing...';

        const userId = await getUserId();
        if (!userId) throw new Error('User ID not found');

        // Trigger backend merge first to clean up cloud data
        await convex.mutation(api.tracker.mergeProjects, { userId });

        const convexStats = await convex.query(api.tracker.getProjectStats, { userId });
        if (!convexStats) throw new Error('Could not fetch data from cloud');

        let total = 0;
        const projects = {};
        const projectMeta = {};

        for (const [siteId, stats] of Object.entries(convexStats)) {
            total += stats.duration;
            projects[siteId] = stats.duration;
            if (stats.name) projectMeta[siteId] = stats.name;
        }

        // Save back to local storage
        await chrome.storage.local.set({
            totalStats: { total, projects },
            projectMeta
        });

        alert('Success! Local data has been synchronized with the cloud.');
        render();
    } catch (err) {
        console.error('Sync failed', err);
        alert('Sync failed: ' + err.message);
    } finally {
        elements.syncBtn.innerHTML = originalText;
        elements.syncBtn.disabled = false;
    }
});

