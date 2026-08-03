# Continuity Guide — Marvel Reading Orders

Node.js scraper, Firestore import CLI, and web frontend for https://www.continuityguide.net/

## Project Structure

```
continuity/
├── importer/              # Data import CLI (scrape + Firestore upload)
│   ├── config.js          # Section/event configuration
│   ├── scraper.js         # Puppeteer browser management
│   ├── parser.js          # DOM extraction (garbage filters included)
│   ├── index.js           # Main orchestrator
│   ├── upload.js          # Firestore upload logic
│   ├── firebase-admin.config.js  # Firebase Admin SDK
│   └── package.json
│
├── frontend/              # Vite + Lit web-components
│   ├── src/
│   │   ├── main.js        # Entry point
│   │   ├── app.js         # <continuity-app> main component
│   │   ├── firebase.js    # Firebase Auth + config
│   │   ├── db.js          # Firestore CRUD functions
│   │   └── components/
│   │       ├── sidebar.js        # Navigation sidebar
│   │       ├── event-view.js     # Event/timeline reader
│   │       └── admin-panel.js    # Admin CRUD panel
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   └── .env.example
│
└── continuity-database.json  # Raw JSON output from scraper
```

## Quick Start

### Local Development (Firebase Emulator)

This is the recommended way to develop and test locally without real Firebase credentials.

```bash
# 1. Install everything
./setup-local.sh

# 2. Start Firebase Emulator Suite (Firestore + Auth)
npm run emulator:start

# 3. In another terminal, import data to the emulator
npm run emulator:import
# Or use the convenience script:
# ./import-data.sh

# 4. In another terminal, start the frontend dev server
npm run dev
```

Access the Firebase Emulator UI at http://localhost:4001

### Production

```bash
# 1. Import data (requires FIREBASE_SERVICE_ACCOUNT)
export FIREBASE_SERVICE_ACCOUNT='{"type":"service_account","project_id":"..."}'
npm run import

# 2. Build and deploy frontend
cd frontend && npm run build
```

## Firestore Data Model

### Collections

**`sections/`** — Top-level reading sections
```
{
  "id": "marvel-premodern",
  "name": "Marvel Pre-Modern",
  "url": "https://www.continuityguide.net/marvel-premodern",
  "type": "multi-event",
  "eventCount": 15,
  "createdAt": timestamp
}
```

**`events/`** — Individual reading events with timelines
```
{
  "id": "marvel-premodern-assemble",
  "title": "Chapter One: Assemble 1961 - 1968",
  "dateRange": "1961 - 1968",
  "description": "...",
  "section": "marvel-premodern",
  "eventSlug": "assemble",
  "eventName": "Assemble",
  "timeline": [
    {
      "dateRange": "8 Aug 1961 - 8 Feb 1962",
      "arcName": null,
      "comics": [{"title": "Fantastic Four (1961) #1-4"}],
      "collectorNotes": null
    }
  ],
  "createdAt": timestamp,
  "updatedAt": timestamp
}
```

## Features

- **Scraper**: Puppeteer-based with single-page reuse, polite delays, garbage filters
- **Import**: Batch upload to Firestore with Firebase Admin SDK
- **Frontend**: Lit web-components with Google Auth, Firestore integration
- **Admin**: CRUD operations for event management
- **Responsive**: Sidebar navigation with event timeline display

## Architecture

| Layer | Technology | Purpose |
|-------|------------|---------|
| Scraper | Puppeteer + JSDOM | Headless Chrome scraping |
| Parser | page.evaluate() | DOM extraction with anti-garbage filters |
| Import | firebase-admin | Firestore batch uploads |
| Frontend | Vite + Lit | Web components SPA |
| Auth | Firebase Auth | Google Sign-In |
| Database | Firestore | NoSQL event timeline storage |

## Local Development (Firebase Emulator)

### Prerequisites

- Node.js 18+
- npm

### Quick Start

```bash
# 1. Install everything
./setup-local.sh

# 2. Start Firebase Emulator Suite (Firestore + Auth)
npm run emulator:start

# 3. In another terminal, import data to the emulator
npm run emulator:import
# Or use the convenience script:
# ./import-data.sh

# 4. In another terminal, start the frontend dev server
npm run dev
```

**Access points:**
- Frontend dev: http://localhost:5173
- Firebase Emulator UI: http://localhost:4001
- Firestore data: http://localhost:8080

### Importing new data

```bash
# Re-scrape and import to emulator
./import-data.sh

# Or full scrape + import
npm run emulator:import
```

### Testing with emulator

The emulator provides:
- **Firestore** — Full database with data, no production charges
- **Auth** — Google Sign-In (any email works in emulator mode)
- **Emulator UI** — Browse data at http://localhost:4001
