# Continuity Guide Scraper

Node.js scraper for https://www.continuityguide.net/ that extracts Marvel comic reading order data into a structured JSON database.

## Sections Scraped

- **Marvel Pre-Modern** (1961–1997) — 15 events — 100% success
- **Marvel Modern** (1998–2024) — 26 events — 100% success
- **Age of Krakoa** (2019–2024) — standalone page — title only (lazy-load content issue)

## Usage

```bash
# Install dependencies
npm install

# Run the scraper
node index.js
```

## Output

A single `continuity-database.json` file:

```json
{
  "generatedAt": "...",
  "sourceUrl": "https://www.continuityguide.net",
  "sections": {
    "marvel-premodern": {
      "name": "Marvel Pre-Modern",
      "url": "https://www.continuityguide.net/marvel-premodern",
      "type": "multi-event",
      "eventCount": 15,
      "events": [
        {
          "eventSlug": "civil-war",
          "eventName": "Civil War",
          "section": "Marvel Modern",
          "title": "CHAPTER FOUR: CIVIL WAR 2006 - 2008",
          "dateRange": "2006 - 2008",
          "description": "...",
          "timeline": [
            {
              "dateRange": "15 Feb 2006",
              "arcName": "The Devil in Cell-Block D",
              "comics": [{ "title": "Daredevil (1998) #82" }],
              "collectorNotes": "..."
            }
          ],
          "readingLists": [],
          "reviews": []
        }
      ]
    }
  }
}
```

## Architecture

| File | Purpose |
|------|---------|
| `config.js` | URLs, section config, event slugs, scrape settings |
| `scraper.js` | Puppeteer single-page browser management, navigation |
| `parser.js` | DOM extraction via `page.evaluate()` — titles, timeline, arcs, comics |
| `index.js` | Main orchestrator — scrapes section by section |

## How It Works

1. Launches a single headless Chrome browser with one reusable page
2. For each Marvel section, scrapes events defined in `config.js`
3. For standalone sections (Age of Krakoa), scrapes the page with scroll-to-load
4. Parses DOM: chapter titles, date ranges, arc names (curly quotes), comic citations, collector notes
5. Combines all data into a single JSON database
6. Polite scraping: 1.5s delay between requests

## Limitations

- **Dynamic content**: Some Squarespace pages lazy-load content via JavaScript that isn't accessible via simple navigation. Pages without "CHAPTER" titles and empty `sqs-block-image` blocks have no extractable timeline.
- **Reviews**: Loaded dynamically via `javascript:void(0)` links — require click interaction, skipped.
- **Age of Krakoa**: Title extracted but timeline blocks not populated (Squarespace lazy-load issue).

## Current Data Summary

| Section | Events | Success | Timeline | Comics |
|---------|--------|---------|----------|--------|
| Marvel Pre-Modern | 15 | 15 | 1424 | 2499 |
| Marvel Modern | 26 | 26 | 1844 | 3264 |
| Age of Krakoa | 0 | 0 | 0 | 0 |
| **Total** | **41** | **41** | **3268** | **5763** |

## Dependencies

- **puppeteer** — Headless Chrome for dynamic content scraping
