Development Plan: Webflow Time Tracker Chrome Extension

1. Project Overview

Goal: Build a Chrome Extension (Manifest V3) that automatically tracks the duration of time spent specifically on Webflow's Designer interface (webflow.com/design/...).

Core Features:

Auto-Detection: Automatically starts the timer when a tab with webflow.com is active.

Idle Detection: Pauses the timer if you walk away from the computer or stop interacting with the browser for a set period (e.g., 60 seconds).

Data Persistence: Saves your time logs locally so they persist even after you close the browser.

Popup Dashboard: A simple popup to view your total tracked time for the day/week.

2. Tech Stack & APIs

Manifest V3: The latest Chrome Extension standard.

chrome.tabs: To detect when you switch to or from a Webflow tab.

chrome.idle: To detect when the computer is locked or you are inactive.

chrome.storage.local: To save the accumulated time data.

chrome.action: To handle the popup icon and interface.

3. File Structure

Create a folder named webflow-tracker and include the following files:

webflow-tracker/
├── manifest.json        # Configuration file
├── background.js        # Core logic (timer, event listeners)
├── popup.html           # UI for viewing time
├── popup.js             # Logic to display time in UI
└── icons/               # Folder for icons (16.png, 48.png, 128.png)


4. Implementation Steps

Step 1: The Manifest (manifest.json)

This file tells Chrome what permissions your extension needs.

Permissions needed: storage (saving time), tabs (checking URLs), idle (pausing when away).

Host Permissions: *://*.webflow.com/* (allows reading URLs on Webflow).

Draft Code:

{
  "manifest_version": 3,
  "name": "Webflow Time Tracker",
  "version": "1.0",
  "permissions": ["storage", "tabs", "idle"],
  "host_permissions": ["*://*.webflow.com/*"],
  "background": {
    "service_worker": "background.js"
  },
  "action": {
    "default_popup": "popup.html"
  }
}


Step 2: The Logic Core (background.js)

This is the "brain" of the extension. It needs to handle three state changes:

Tab Activation: User switches to a Webflow tab -> Start Timer.

Tab Deactivation: User switches away from Webflow -> Stop & Save.

Idle State: User leaves computer -> Stop & Save.

Key Logic Snippet:

let startTime = null;
let currentTabId = null;

// Function to save accumulated time
function saveTime() {
  if (startTime) {
    const duration = Date.now() - startTime;
    // Get current total from storage, add duration, save back
    chrome.storage.local.get(['totalTime'], (result) => {
      const newTotal = (result.totalTime || 0) + duration;
      chrome.storage.local.set({ totalTime: newTotal });
    });
    startTime = null;
  }
}

// Check if a tab is Webflow
function isWebflow(url) {
  return url && url.includes('webflow.com/design');
}

// Listener: Tab Changed
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  saveTime(); // Save previous session if any
  const tab = await chrome.tabs.get(activeInfo.tabId);
  if (isWebflow(tab.url)) {
    startTime = Date.now();
    currentTabId = activeInfo.tabId;
  }
});

// Listener: URL Changed (e.g., navigating within Webflow)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tabId === currentTabId && changeInfo.status === 'complete') {
    if (!isWebflow(tab.url)) {
      saveTime(); // User navigated away from Designer
    } else if (!startTime) {
      startTime = Date.now(); // User navigated INTO Designer
    }
  }
});

// Listener: Idle (User walked away)
chrome.idle.setDetectionInterval(60); // 60 seconds
chrome.idle.onStateChanged.addListener((state) => {
  if (state === 'idle' || state === 'locked') {
    saveTime();
  } else if (state === 'active') {
    // Check if current tab is still Webflow and resume
    chrome.tabs.query({active: true, currentWindow: true}, (tabs) => {
      if (tabs[0] && isWebflow(tabs[0].url)) {
        startTime = Date.now();
      }
    });
  }
});


Step 3: The User Interface (popup.html & popup.js)

This needs to read the data from storage and format it nicely (e.g., "2h 15m").

Popup Logic:

On load, call chrome.storage.local.get(['totalTime']).

Convert the milliseconds into Hours/Minutes.

Display it in a clean div.

Step 4: Refinements & Testing

Testing: Load the extension as "Unpacked" in chrome://extensions.

Edge Cases: Test what happens when you minimize the browser vs. just switching tabs.

Reset Button: Add a button in the popup to clear the stored time (useful for starting a new day).

5. Future Enhancements (V2)

Daily vs. All-time: Structure your data as { "2023-10-27": 5400000 } to track specific days.

Project Specific: Parse the URL to find the project slug (e.g., /design/my-cool-site) and track time per project.

Badge Text: Show the current time directly on the extension icon using chrome.action.setBadgeText.

6. Proposed Features (Backlog)

Weekly/Monthly Dashboard:
- Add a "History" tab or button to view time accumulated over the last 7 or 30 days.
- Benefit: Helps users understand their long-term productivity and billable hours.

Data Export:
- Export data to CSV or JSON.
- Benefit: Essential for freelancers to generate invoices or import data into other tools.

Hourly Rate & Billable Amount:
- Allow users to set an hourly rate (global or per project).
- Benefit: Instantly see how much money has been earned for the day/week.

Idle Timeout Configuration:
- Settings page to customize idle detection time (currently hardcoded to 60s).
- Benefit: Accommodates different working styles.

Project Grouping / Client Management:
- Allow manual grouping of detected project names under "Client" aliases.
- Benefit: Clean up the list if project names are messy.

Pomodoro Mode:
- A "Focus Mode" that alerts you to take a break after X minutes of Webflow work.
- Benefit: Health and sustained productivity.

Auto-Reset Settings:
- Option to configure when "Today" resets (e.g., at 4 AM instead of midnight).