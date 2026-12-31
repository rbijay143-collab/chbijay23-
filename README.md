# Fiber Customer Map — Localhost Setup

Run the dashboard locally on your own computer (`http://localhost:3000`) with automatic local hard-drive persistence.

## Quick Start

### Option 1: One-click launcher
- **Windows**: Double-click `start-localhost.bat`
- **macOS / Linux**: Run `./start-localhost.sh`

### Option 2: Terminal
1. Install Node.js (v20+ recommended).
2. Install packages (first time only):
   ```bash
   npm install
   ```
3. Start the localhost server:
   ```bash
   npm run localhost
   ```
4. Open `http://localhost:3000` in your browser.

To run an optimized production build locally:
```bash
npm run localhost:prod
```

## Where Data Is Saved on Localhost
- Server JSON database: `./data/fiber-customers.json` (saved directly on your computer's hard drive and survives PC restarts).
- Browser local storage: OPFS + IndexedDB + optional linked `.json` file via the **Local disk** button in the top bar.

## Optional Port / Host Configuration
You can pass flags or set environment variables:
```bash
npx tsx server.ts --port 3000 --host 0.0.0.0
```
