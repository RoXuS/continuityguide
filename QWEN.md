# Continuity Guide — Project Context

## Overview

A full-stack web application that scrapes [continuityguide.net](https://www.continuityguide.net) — a fan-curated Marvel comic reading order site — and stores the data in Firebase Firestore for a SPA frontend. The scraper uses Puppeteer to parse Squarespace-rendered pages, with sophisticated anti-garbage filters to extract comic citations, arc names, and collector notes.

**Three layers:**
1. **Scraper/Importer** (Node.js + Puppeteer + JSDOM) — headless browser scraping → Firestore import via Admin SDK
2. **Frontend** (Vite + Lit web components + TypeScript) — SPA with Google Auth, Firestore CRUD, admin panel
3. **Firebase** — Firestore (data), Auth (Google Sign-In), Emulator Suite (local dev)

## Architecture

```
continuity/
├── index.js              # Root orchestrator (scraper → JSON output)
├── scraper.js            # Puppeteer browser management (single-page reuse)
├── parser.js             # DOM extraction: header, timeline, comics, arc names
├── config.js             # Section/event config: Marvel Pre-Modern, Marvel Modern, Age of Krakoa
├── continuity-database.json  # Scraped JSON output
├── firebase.json         # Firebase config (emulator ports, rules path)
├── firestore.rules       # Read=public, write=authenticated
├── firestore.indexes.json
├── setup-local.sh        # Full local dev setup (npm install all layers)
├── start-emulator.sh     # Start Firebase Emulator in background
├── import-data.sh        # Import scraped data to emulator
│
├── importer/             # Import CLI (scrape + Firestore upload)
│   ├── index.js          # Main: scrape → JSON → upload to Firestore
│   ├── scraper.js        # Puppeteer browser (single reusable page)
│   ├── parser.js         # DOM extraction for Squarespace pages
│   ├── config.js         # Section/event config (duplicate of root)
│   ├── upload.js         # Firestore Admin SDK batch upload
│   ├── firebase-admin.config.js  # Admin SDK init (service account or emulator)
│   └── package.json
│
└── frontend/             # Vite + Lit SPA (TypeScript)
    ├── index.html
    ├── tsconfig.json     # Strict TS: ES2020, bundler moduleResolution, decorators
    ├── vite.config.js
    ├── package.json      # lit, firebase, typescript, vite
    └── src/
        ├── main.ts       # Entry point (imports app.ts)
        ├── app.ts        # <continuity-app> root component
        ├── firebase.ts   # Firebase init, auth helpers, emulator conn
        ├── db.ts         # Firestore CRUD: Section, Event, TimelineEntry types
        └── components/
            ├── sidebar.ts       # <continuity-sidebar> nav (sections + events)
            ├── event-view.ts    # <continuity-event-view> timeline reader
            └── admin-panel.ts   # <continuity-admin-panel> edit/delete events
```

## Firestore Data Model

### `sections/` collection
```
{ id: slug, name: string, url: string, type: 'multi-event' | 'standalone', eventCount: number, createdAt: timestamp }
```

### `events/` collection
```
{
  id: "{sectionSlug}-{eventSlug}",  // e.g. "marvel-premodern-assemble"
  title: string,                    // "Chapter One: Assemble 1961 - 1968"
  dateRange: string,                // "1961 - 1968"
  description: string,              // extracted from page <p> (100-1500 chars)
  section: string,                  // section slug
  eventSlug: string,                // event slug
  eventName: string,                // display name
  timeline: [{
    dateRange: string,
    arcName: string | null,         // first arc (normalized: "Anti-Arach9" → "Anti-Arachnid")
    multipleArcs: string[] | null,
    comics: [{ title: string }],    // "Fantastic Four (1961) #1-4"
    collectorNotes: string | null
  }],
  createdAt: timestamp,
  updatedAt: timestamp
}
```

### Firestore Rules
- **Read**: public (`true`)
- **Write**: requires authentication (`request.auth != null`)

## Building and Running

### Local Development (Recommended: Firebase Emulator)

```bash
# Full setup (all layers)
./setup-local.sh

# Start Firebase Emulator (Firestore + Auth)
npm run emulator:start

# Import scraped data to emulator
npm run emulator:import
# Or: ./import-data.sh

# Start frontend dev server
npm run dev
```

**Access points:**
- Frontend: http://localhost:5173
- Firebase Emulator UI: http://localhost:4001
- Firestore: http://localhost:8080
- Auth: http://localhost:9099

### Production

```bash
# Import data (requires service account)
export FIREBASE_SERVICE_ACCOUNT='{"type":"service_account","project_id":"..."}'
npm run import

# Build + deploy frontend
cd frontend && npm run build
```

### Individual Commands

| Command | Description |
|---------|-------------|
| `npm run emulator:start` | Start Firebase Emulator Suite |
| `npm run emulator:import` | Scrape + import to emulator |
| `npm run import` | Scrape + import to production |
| `npm run dev` | Start frontend Vite dev server |
| `cd frontend && npm run build` | Build production bundle |
| `cd frontend && npm run preview` | Preview production build |

## Key Technical Details

### Scraper Design
- **Single-page reuse**: One Puppeteer page instance across all requests (no per-request page creation)
- **Polite delays**: 1500ms between requests to avoid rate limiting
- **Navigation wait**: `networkidle2` + 1.5s extra for Squarespace lazy loading
- **Scroll-to-load**: 20 scroll steps (800px each) for standalone pages like Age of Krakoa

### Parser Logic (`parser.js`)
- **Timeline extraction**: Queries `div.sqs-block-image.sqs-text-ready` blocks
- **Arc name filtering**: Rejects comic citations (`Title (YEAR) #N`), truncated text, forum fragments, ordinals, author commentary
- **Date extraction**: Regex for `"15 Feb 2006"` or `"1 Mar 2006 - 19 Jul 2006"`
- **Comic extraction**: Regex for `"Title (YEAR) #N"` or `"Title (YEAR) #N-N"`
- **Header quirks**: Normalizes site rendering issues (e.g., "Anti-Arach9" → "Anti-Arachnid", lowercase roman numerals in chapter names)
- **Description filtering**: Excludes metadata fragments (Notes:, Collectors:, usernames), CSS artifacts, cookie banners

### Sections (from `config.js`)
1. **Marvel Pre-Modern** — 15 events (assemble, kreeskrullwar, etc.)
2. **Marvel Modern** — 26 events (civil-war, secret-invasion, king-in-black, etc.)
3. **Age of Krakoa** — standalone page (scrolled for lazy content)

### Frontend Architecture (TypeScript + Lit)
- **Strict TypeScript** (`tsconfig.json`): ES2020 target, bundler moduleResolution, noUnusedLocals, noUnusedParameters, noImplicitReturns, noImplicitOverride
- **Type aliasing**: `Event as EventType` in imports to avoid collision with browser `Event` interface
- **Lit decorators**: `@state()` for reactive properties, `override` modifier on class member overrides
- **Component tree**: `<continuity-app>` → `<continuity-sidebar>` + `<continuity-event-view>` + `<continuity-admin-panel>`
- **Firebase integration**: Emulator auto-connect in dev (`VITE_USE_EMULATOR !== 'false'`), fallback demo config in production

## Development Conventions

- **Import extensions**: All local imports use `.js` extension (even though files are `.ts`) — required by Vite with `moduleResolution: "bundler"`
- **Lit event payloads**: Use `CustomEvent<{id: string}>` with explicit `detail` type, cast via `as unknown as CustomEvent<...>` to avoid browser Event type collision
- **Error handling**: All error catch blocks use `err instanceof Error ? err.message : String(err)` pattern
- **Fire and forget async**: `void this._loadData()` in `connectedCallback` (don't await Lit lifecycle methods)
- **No unused imports**: Strict `noUnusedLocals` enforced — side-effect imports use `import './module.js'` form

## Configuration

### Firebase Emulator Ports
| Service | Port |
|---------|------|
| Firestore | 8080 |
| Auth | 9099 |
| Hub | 4000 |
| UI | 4001 |

### Environment Variables (frontend)
| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_FIREBASE_API_KEY` | `demo-key` | Firebase API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | `localhost:9099` | Auth domain |
| `VITE_FIREBASE_PROJECT_ID` | `continuity-guide` | Project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | `continuity-guide.appspot.com` | Storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `123456789` | Messaging sender ID |
| `VITE_FIREBASE_APP_ID` | `1:123456789:web:abc123` | App ID |
| `VITE_USE_EMULATOR` | (truthy in dev) | Enable emulator connection |

## Important Notes

- The scraper is the **source of truth** — all Firestore data originates from `continuityguide.net`
- `config.js` defines which events to scrape per section — changing it changes the scraper behavior
- The Age of Krakoa section is a **single long page** (not event-per-slug), scraped with scroll-to-load
- Reviews are **intentionally skipped** in the parser (require dynamic interaction: clicking `[Reviews]` button)
- Production deployment requires Firebase service account credentials via `FIREBASE_SERVICE_ACCOUNT` env var
