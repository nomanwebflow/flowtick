# Webflow Time Tracker

A Chrome extension that automatically tracks time spent working in the Webflow Designer and project dashboards. Keep detailed logs of your Webflow projects with cloud sync and beautiful visualizations.

![Version](https://img.shields.io/badge/version-1.0.1-blue.svg)
![License](https://img.shields.io/badge/license-ISC-green.svg)

## Features

- **Automatic Time Tracking** - Automatically starts tracking when you open Webflow Designer or project dashboards
- **Smart Project Detection** - Identifies projects by unique site ID for accurate tracking across renamed projects
- **Daily Breakdown** - View your time spent per day with project-level breakdowns
- **Cloud Sync** - All data synced to Convex cloud for access across devices
- **Idle Detection** - Automatically pauses tracking when you're away or switch focus
- **Clean UI** - Modern, dark-themed interface with smooth animations
- **Real-time Updates** - Live timer updates while the popup is open

## Screenshots

### Main Interface
The extension shows total time tracked across all projects with a clean, modern interface.

### Daily Breakdown
Switch to the Daily Breakdown tab to see your time logged per day, with individual project breakdowns for each day.

## Installation

### From Source

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/webflow-time-tracker.git
   cd webflow-time-tracker
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up Convex**
   - Create a free account at [Convex](https://www.convex.dev/)
   - Run `npx convex dev` to set up your backend
   - Copy your Convex URL

4. **Configure environment**
   ```bash
   cp .env .env.local
   ```
   Add your Convex URL to `.env.local`:
   ```
   VITE_CONVEX_URL=https://your-deployment.convex.cloud
   ```

5. **Build the extension**
   ```bash
   npm run build
   ```

6. **Load in Chrome**
   - Open Chrome and navigate to `chrome://extensions/`
   - Enable "Developer mode" (toggle in top-right)
   - Click "Load unpacked"
   - Select the `dist` folder from the project

## Usage

1. **Start Tracking**
   - Simply open any Webflow Designer page or project dashboard
   - The extension will automatically start tracking
   - Badge will show "ON" when active

2. **View Stats**
   - Click the extension icon to view your statistics
   - See total time and per-project breakdowns
   - Switch to "Daily Breakdown" tab for day-by-day analysis

3. **Sync Data**
   - Click the "Sync" button to force a cloud sync
   - Data automatically syncs after each tracking session

## How It Works

### Smart Project Detection
The extension uses multiple methods to identify projects:
1. Extracts the unique `siteId` from the Webflow page (hashed for privacy)
2. Falls back to cleaned project name if siteId unavailable
3. Automatically consolidates renamed projects under a single entry

### Automatic Tracking
Tracking starts when:
- You switch to a Webflow Designer tab
- You navigate to a project dashboard
- Chrome regains focus on a Webflow tab

Tracking stops when:
- You switch to a non-Webflow tab
- You navigate away from Designer/Dashboard
- Your computer goes idle (60 seconds)
- Chrome loses focus

### Data Storage
- **Session data**: Stored in Chrome session storage (temporary)
- **Local stats**: Stored in Chrome local storage (persistent)
- **Cloud backup**: Synced to Convex backend for cross-device access

## Tech Stack

- **Frontend**: Vanilla JavaScript with modern CSS
- **Backend**: [Convex](https://www.convex.dev/) for real-time cloud sync
- **Build Tool**: Vite
- **Extension API**: Chrome Extensions Manifest V3

## Project Structure

```
webflow-time-tracker/
├── src/
│   ├── background.js      # Service worker - handles tracking logic
│   ├── popup.html         # Extension popup interface
│   ├── popup.js           # Popup logic and rendering
│   ├── popup.css          # Popup styling
│   ├── utils.js           # Shared utilities
│   ├── components/        # UI components
│   └── icons/             # Extension icons
├── convex/
│   ├── schema.ts          # Database schema
│   └── tracker.ts         # Backend functions
├── manifest.json          # Extension manifest
└── vite.config.js         # Build configuration
```

## Development

### Local Development
```bash
npm run dev
```

### Building for Production
```bash
npm run build
```

### Convex Backend Development
```bash
npx convex dev
```

## Configuration

### Idle Detection
You can modify the idle detection interval in `src/background.js`:
```javascript
const IDLE_DETECTION_INTERVAL = 60; // seconds
```

### Tracked URLs
The extension tracks these Webflow pages:
- `webflow.com/design/*` - Designer
- `*.design.webflow.com` - Designer (subdomain)
- `webflow.com/dashboard/sites/*` - Project dashboards

Modify the `isWebflowDesigner()` function in `src/background.js` to customize.

## Privacy

- Project site IDs are hashed using SHA-256 before storage
- Only tracking data (time and project info) is stored
- No personal information is collected
- All data stays in your Convex account

## Troubleshooting

### Extension not tracking
1. Make sure you're on a Webflow Designer or project dashboard page
2. Check that the extension is enabled in `chrome://extensions/`
3. Look for the "ON" badge when tracking is active

### Sync issues
1. Verify your Convex URL in `.env.local`
2. Check browser console for errors (F12)
3. Try clicking the "Sync" button manually

### Data not showing
1. Make sure you've spent time in Webflow Designer
2. Try refreshing the extension popup
3. Check if Convex backend is running (`npx convex dev`)

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## License

ISC License - feel free to use this project for personal or commercial purposes.

## Support

If you encounter any issues or have questions:
- Open an issue on GitHub
- Check the Troubleshooting section above

## Roadmap

- [ ] Export data to CSV
- [ ] Weekly/monthly summary reports
- [ ] Goal setting and notifications
- [ ] Dark/light theme toggle
- [ ] Custom project tags and categories
- [ ] Integration with time tracking services

---

Made with ❤️ for Webflow designers and developers
