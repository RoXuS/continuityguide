/**
 * Parser pour Continuity Guide (Squarespace).
 * Utilise Puppeteer page.evaluate() pour extraire les données directement
 * depuis le DOM renderé.
 */

/**
 * Extract comic timeline blocks from Squarespace image-block elements.
 * Each block: date + arc names (in curly quotes) + comics + collector notes.
 */
function extractTimelineBlocks(page) {
  return page.evaluate(() => {
    const blocks = [];

    // Squarespace image-blocks contain comic entries
    const blockElements = Array.from(
      document.querySelectorAll('div.sqs-block-image.sqs-text-ready')
    );

    for (const el of blockElements) {
      // Get text from the inner sqs-block-content div
      const inner = el.querySelector('div.sqs-block-content');
      const text = inner ? inner.textContent.trim() : el.textContent.trim();

      // Also extract text from .image-subtitle (Sentry crossover links, etc.)
      const subtitleEl = el.querySelector('.image-subtitle, .image-subtitle.sqs-dynamic-text');
      const subtitleText = subtitleEl ? subtitleEl.textContent.trim() : '';
      const combinedText = text + ' ' + subtitleText;

      if (!text || text.length < 10) continue;

      // Extract date range: "15 Feb 2006" or "1 Mar 2006 - 19 Jul 2006"
      const dateMatch = combinedText.match(
        /(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s*(?:\d{4})?(?:\s*[-–—]\s*\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s*(?:\d{4})?)?)/
      );
      const dateRange = dateMatch ? dateMatch[1].trim() : '';

      // Extract arc names — text between curly/smart quotes (Unicode: \u201C and \u201D)
      // Also handle regular double quotes
      const arcMatches = combinedText.matchAll(/[\u201C\u201D"'](.+?)[\u201C\u201D"']/g);
      const arcNames = [];
      for (const m of arcMatches) {
        const name = m[1].trim();
        // Filter false positives: garbage arc names from discussion fragments,
        // author commentary, ordinals, truncated text, and comic citations.
        // Reject anything matching a comic citation pattern: "Title (YEAR) #N"
        // Also handles colons in titles like "Marvels: Eye of the Camera (2008) #1-6"
        // And slashes like "Sentry/Fantastic Four (2001) #1"
        const isComicCitation = /[A-Z][A-Za-z\s&\'\-:\/.]+\(?\d{4}\)?\s*#\d+(?:\s*[-–—]\s*\d+)?/.test(name);
        if (
          name.length >= 6 &&
          name.length < 100 &&
          !isComicCitation &&
          !/collectors?|issues?|occurs|takes\s+place|volume/i.test(name) &&
          !/^\d+$/.test(name) &&
          // Reject text starting mid-word (truncated/discussion fragments like "s just", "ll be", "t on")
          !/^[a-z][a-z\s'\u2019]/.test(name) &&
          // Reject ordinals used as generic placeholders (e.g. "part two")
          !/part\s+(one|two|three|four|five|six|seven|eight|nine|ten)/i.test(name) &&
          // Reject forum/discussion fragments
          !/last i checked|let me know|missing some context|search for it/i.test(name) &&
          // Reject author commentary / editorial notes
          !/continuity dilemmas|months later|years later|decades later/i.test(name) &&
          // Reject truncated numeric references (e.g. "The 198" → "The 198X")
          !/^the\s+\d{2,3}\s*$/i.test(name)
        ) {
          arcNames.push(name);
        }
      }

      // Extract Deep Links from anchor elements within this block
      // Each comic citation is rendered as: <a href="https://share.marvel.com/sharing/issue/...">Comic Title</a>
      const linkMap = new Map(); // comicTitle -> deepLink
      const anchors = el.querySelectorAll('a[href]');
      for (const a of anchors) {
        const href = (a.getAttribute('href') || '').trim();
        const anchorText = (a.textContent || '').trim();
        // Only capture Marvel deep links (share.marvel.com or marvel.smart.link)
        if ((href.includes('share.marvel.com') || href.includes('marvel.smart.link')) && anchorText) {
          // Check if this anchor text looks like a comic citation
          // Also handles colons, slashes, and "vs." in titles like "Sentry vs. The Void (2001) #1"
          if (/^[A-Z][A-Za-z\s&\'\-:\/.]+(?:\([^)]*\))\s*#\d+(?:\s*[-–—]\s*\d+)?$/.test(anchorText)) {
            linkMap.set(anchorText, href);
          }
        }
      }

      // Extract comic citations from combined text (main block + subtitle)
      // Also handles colons, slashes, and "vs." in titles like "Sentry vs. The Void (2001) #1"
      const comicMatches = combinedText.matchAll(
        /([A-Z][A-Za-z\s&\'\-:\/.]+(?:\([^)]*\))\s*#\d+(?:\s*[-–—]\s*\d+)?)/g
      );
      const comics = [];
      const seen = new Set();
      for (const match of comicMatches) {
        const title = match[1].trim();
        if (!seen.has(title) && title.length < 120) {
          seen.add(title);
          // Attach deep link if found
          const deepLink = linkMap.has(title) ? linkMap.get(title) : null;
          comics.push({ title, deepLink });
        }
      }

      // Extract collector notes
      const collectorMatch = combinedText.match(/Collectors?:\s*([^\n]*?(?=\n\d|$))/);
      const collectorNotes = collectorMatch ? collectorMatch[1].trim() : null;

      // Extract cover image from <img> tag inside this block
      const imgEl = el.querySelector('img');
      const coverImage = imgEl ? (imgEl.getAttribute('data-src') || imgEl.getAttribute('src') || null) : null;

      blocks.push({ dateRange, arcNames, comics, collectorNotes, coverImage });
    }

    return { timelineBlocks: blocks };
  });
}

/**
 * Normalize arc names for known site rendering quirks.
 */
function normalizeArcName(name) {
  return name
    .replace('Anti-Arach9', 'Anti-Arachnid');  // site renders "9" instead of "n"
}

/**
 * Extract the event header: title, date range, description.
 */
function extractHeader(page) {
  return page.evaluate(() => {
    const result = { title: '', dateRange: '', description: '' };

    // Title: look for H4 element with "CHAPTER", "AGE" or "ERA" text
    const h4 = document.querySelector('h4');
    if (h4) {
      const text = h4.textContent?.trim().replace(/\s+/g, ' ');
      if (/chapter|era|age/i.test(text)) {
        // Normalize known site rendering quirks
        let normalized = text
          .replace(/Chapter 0ne/i, 'Chapter One')  // "0" rendered as zero
          .replace(/Phoenix SAga/i, 'Phoenix Saga')  // typo in site
          .replace(/X-MEn/i, 'X-Men');  // "E" rendered as capital

        // Fix lowercase chapter roman numerals (site renders "Chapter six:" instead of "Chapter SIX:")
        const romanWords = [
          'one','two','three','four','five','six','seven','eight','nine','ten',
          'eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen',
          'eighteen','nineteen','twenty','twenty-one','twenty-two','twenty-three',
          'twenty-four','twenty-five','twenty-six',
        ];
        for (const word of romanWords) {
          const upper = word.toUpperCase();
          // Match "Chapter word:" or "Chapter word -" or "Chapter word " (lowercase)
          const pattern = new RegExp(`(Chapter\\s+)${word}([\\s:–—])`, 'i');
          normalized = normalized.replace(pattern, `$1${upper}$2`);
        }

        result.title = normalized;
      }
    }

    // Date range from title — match "1961 - 1968" or "1960's - 2000's"
    if (!result.dateRange && result.title) {
      // Normalize: replace all apostrophe-like chars with nothing, then extract
      const cleanTitle = result.title.replace(/[\u2019\u2018\u0027]/g, '');
      // Match years, allowing an optional 's' suffix and normalizing the output
      const dateMatch = cleanTitle.match(/(\d{4})\s*s?\s*[-–—]\s*(\d{4})/);
      if (dateMatch) {
        result.dateRange = `${dateMatch[1]} - ${dateMatch[2]}`;
      } else {
        // Decade format: "60s - 00s" (2-digit years)
        const decadeMatch = cleanTitle.match(/(\d{2})\s*s?\s*[-–—]\s*(\d{2})/);
        if (decadeMatch) {
          result.dateRange = `19${decadeMatch[1] || '00'}'s - 20${decadeMatch[2] || '00'}'s`;
        }
      }
    }

    // Description: look for a <P> element with descriptive text about the event
    // It should be substantial text, not CSS, not navigation, not username
    // CRITICAL: Skip paragraphs that are metadata fragments (Notes, Collectors, dates)
    const paragraphs = Array.from(document.querySelectorAll('p'));
    for (const p of paragraphs) {
      const text = p.textContent?.trim().replace(/\s+/g, ' ');
      // Must be between 100 and 1500 chars
      // Must not be a username pattern, CSS, or navigation
      if (
        text &&
        text.length > 100 &&
        text.length < 1500 &&
        // Username/annotation patterns: "Username: text" or "Word Word: date"
        !/^[A-Za-z]+:\s/.test(text) && // single-word username colon pattern
        !/^\w+\s+\w+:/.test(text) && // two-word username pattern
        !/^Chapter /i.test(text) && // not title itself
        !/--tweak-/.test(text) &&    // not CSS
        !/sqs-block|data-block/.test(text) && // not Squarespace internals
        !/cookies|visitor|stats/i.test(text) && // not cookie banner
        // Exclude website footer/disclaimer
        !/this is an unofficial fan site/i.test(text) &&
        // Exclude metadata fragments: Notes, Collectors, or date-prefixed text
        !/^notes?\s*:.*$/i.test(text) &&
        !/^collectors?\s*:.*$/i.test(text) &&
        // Exclude descriptions that start with a date range (collector note leak)
        !/^\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s*[\d,\'s\-–—]/i.test(text) &&
        // Exclude descriptions that start with a comic citation (collector note leak)
        !/^[A-Z][A-Za-z\s&\'\-]+(?:\([^)]*\))?\s*#\d+(?:\.?\d*)?(\s|Notes:)/i.test(text)
      ) {
        result.description = text;
        break;
      }
    }

    return result;
  });
}

/**
 * Extract reviews from the page.
 * NOTE: Reviews on this site are loaded dynamically via javascript:void(0) links.
 * They require clicking a "[Reviews]" button to render. For this scraper, we skip
 * reviews since they require interaction simulation.
 */
function extractReviews(page) {
  return page.evaluate(() => {
    // Reviews are dynamically loaded — skip extraction
    // They appear when clicking "[Reviews]" links (javascript:void(0))
    return [];
  });
}

/**
 * Extract section landing page: event links list.
 */
function extractSectionLinks(page) {
  return page.evaluate(() => {
    const events = [];
    const main = document.querySelector('main');
    if (!main) return events;

    const links = Array.from(main.querySelectorAll('a[href]'));
    const seen = new Set();
    const nonEvents = new Set([
      'marvel-premodern', 'marvel-modern', 'ageofkrakoa', 'dccomics',
      'cart', 'home', '',
    ]);

    for (const a of links) {
      const href = (a.getAttribute('href') || '').toLowerCase();
      const match = href.match(/^\/([a-z0-9\-]+)\/?$/);
      if (match) {
        const slug = match[1];
        if (!nonEvents.has(slug) && !seen.has(slug)) {
          seen.add(slug);
          const name = a.textContent?.trim().replace(/\s+/g, ' ');
          if (name && name.length > 2) {
            events.push({ slug, name, url: `https://www.continuityguide.net/${slug}` });
          }
        }
      }
    }

    return events;
  });
}

/**
 * Extract section landing page data (title, description, instructions).
 */
function extractSectionData(page) {
  return page.evaluate(() => {
    const result = { title: '', description: '', instructions: [] };

    const h1 = document.querySelector('h1');
    if (h1) {
      result.title = h1.textContent?.trim().replace(/\s+/g, ' ');
    }

    const desc = document.querySelector('.page-description, .intro-text, .section-description');
    if (desc) {
      result.description = desc.textContent?.trim().replace(/\s+/g, ' ');
    }

    const ol = document.querySelector('main ol, .instructions ol');
    if (ol) {
      for (const li of ol.querySelectorAll('li')) {
        const text = li.textContent?.trim().replace(/\s+/g, ' ');
        if (text.length > 10) {
          result.instructions.push(text);
        }
      }
    }

    return result;
  });
}

/**
 * Parse an event page using Puppeteer page object.
 */
async function parseEventPage(page) {
  const [header, timelineData, reviews] = await Promise.all([
    extractHeader(page),
    extractTimelineBlocks(page),
    extractReviews(page),
  ]);

  const timeline = [];

  for (const block of timelineData.timelineBlocks) {
    // Skip empty entries: no comics AND no arc names AND no date range
    if (
      block.comics.length === 0 &&
      (!block.arcNames || block.arcNames.length === 0) &&
      !block.dateRange
    ) continue;

    const entry = {
      dateRange: block.dateRange,
      arcName: block.arcNames.length > 0 ? normalizeArcName(block.arcNames[0]) : null,
      multipleArcs: block.arcNames.length > 1 ? block.arcNames.map(normalizeArcName) : null,
      comics: block.comics.map(({ title, deepLink }) => ({ title, deepLink })),
      coverImage: block.coverImage,
      collectorNotes: block.collectorNotes,
    };

    // Skip duplicates: same dateRange + arcName + same comic titles
    const key = [
      entry.dateRange,
      entry.arcName || '',
      entry.comics.map(c => c.title).sort().join('|'),
    ].join('|||');
    const isDup = timeline.some(e => {
      const eKey = [
        e.dateRange,
        e.arcName || '',
        e.comics.map(c => c.title).sort().join('|'),
      ].join('|||');
      return eKey === key;
    });
    if (isDup) continue;

    timeline.push(entry);
  }

  return {
    title: header.title,
    dateRange: header.dateRange,
    description: header.description,
    timeline,
    reviews,
    readingLists: [],
  };
}

/**
 * Parse a section landing page.
 */
async function parseSectionPage(page) {
  const [data, links] = await Promise.all([
    extractSectionData(page),
    extractSectionLinks(page),
  ]);

  return {
    ...data,
    events: links,
  };
}

/**
 * Extract Age of Krakoa events from image blocks.
 * AoK uses a different layout: each event is an <img> with the event name
 * in its data-src filename, and the timeline text is in the next sibling code-block.
 */
function extractAgeOfKrakoaBlocks(page) {
  return page.evaluate(() => {
    const blocks = [];
    const allImageBlocks = Array.from(
      document.querySelectorAll('div.sqs-block-image.sqs-text-ready')
    );

    // Skip first 2 (navigation: pre-modern.png, Modern.png) and last 3
    // (pre-modern.png, Modern.png, COGU+Header.png)
    const startIdx = 2;
    const endIdx = allImageBlocks.length - 3;

    for (let i = startIdx; i <= endIdx; i++) {
      const block = allImageBlocks[i];
      const img = block.querySelector('img');
      if (!img) continue;

      const dataSrc = img.getAttribute('data-src') || img.src || '';
      // Extract filename from URL, decode URI, replace + with space, strip .png
      const parts = dataSrc.split('/');
      const filename = parts[parts.length - 1] || '';
      const rawName = decodeURIComponent(filename)
        .replace(/\+/g, ' ')
        .replace(/\.png$/, '');

      // Get sibling element text content
      const sibling = block.nextElementSibling;
      const siblingText = sibling ? sibling.textContent.trim().replace(/\s+/g, ' ') : '';

      // Skip if sibling is empty or doesn't start with a date (House of X has CSS, not timeline)
      if (!siblingText || !/^\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i.test(siblingText)) {
        continue;
      }

      // Extract date range (use new RegExp to avoid regex literal conflicts in page.evaluate)
      const dateRegex = new RegExp(
        '(\\d{1,2}\\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\s*(?:\\d{4})?(?:\\s*[-–—]\\s*\\d{1,2}\\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\s*(?:\\d{4})?))(?=\\s+[A-Z])'
      );
      const dateMatch = siblingText.match(dateRegex);
      const dateRange = dateMatch ? dateMatch[1].trim() : '';

      // Extract comic citations after the date range
      const comics = [];
      const seen = new Set();
      const comicText = dateMatch ? siblingText.substring(dateMatch.index + dateMatch[0].length) : '';
      const comicMatches = comicText.matchAll(
        /([A-Z][A-Za-z\s&\x27\-]+(?:\([^)]*\))\s*#\d+(?:\s*[-–—]\s*\d+)?)/g
      );
      for (const m of comicMatches) {
        const title = m[1].trim();
        if (!seen.has(title) && title.length < 120) {
          seen.add(title);
          comics.push({ title });
        }
      }

      // Extract collector notes (after "Notes:")
      const notesMatch = siblingText.match(/Notes:\s*(.*?)(?=\n|$)/s);
      const collectorNotes = notesMatch ? notesMatch[1].trim() : null;

      blocks.push({
        eventName: rawName,
        dateRange,
        comics,
        collectorNotes,
      });
    }

    return { aokBlocks: blocks };
  });
}

/**
 * Parse the Age of Krakoa standalone page.
 * Extracts event names from image filenames, timeline from sibling code-blocks.
 */
async function parseAgeOfKrakoaPage(page) {
  const [sectionData, blockData] = await Promise.all([
    extractSectionData(page),
    extractAgeOfKrakoaBlocks(page),
  ]);

  const timeline = [];

  for (const block of blockData.aokBlocks) {
    const entry = {
      dateRange: block.dateRange,
      arcName: null,
      multipleArcs: null,
      comics: block.comics,
      collectorNotes: block.collectorNotes,
      eventName: block.eventName,
    };

    timeline.push(entry);
  }

  return {
    title: sectionData.title || 'AGE OF KRAKOA 2019-2024',
    dateRange: '2019 - 2024',
    description: sectionData.description || '',
    timeline,
    reviews: [],
    readingLists: [],
  };
}

module.exports = {
  parseEventPage,
  parseSectionPage,
  parseAgeOfKrakoaPage,
};
