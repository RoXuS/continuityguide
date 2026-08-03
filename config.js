const BASE_URL = 'https://www.continuityguide.net';

/**
 * Section configuration: each section defines a parent page
 * and the event slugs found on it.
 */
const SECTIONS = [
  {
    name: 'Marvel Pre-Modern',
    slug: 'marvel-premodern',
    url: `${BASE_URL}/marvel-premodern`,
    events: [
      'assemble',
      'kreeskrullwar',
      'kangwar',
      'phoenixsaga',
      'secretwars80s',
      'secretwars2',
      'inferno',
      'infinity-gauntlet',
      'infinity-war',
      'age-of-apocalypse',
      'onslaught',
      'heroesreborn',
      'maximumsecurity',
      'kangdynasty',
      'planetx-premodern',
    ],
  },
  {
    name: 'Marvel Modern',
    slug: 'marvel-modern',
    url: `${BASE_URL}/marvel-modern`,
    events: [
      'prologue',
      'planetx',
      'disassembled',
      'house-of-m',
      'civil-war',
      'world-war-hulk',
      'secret-invasion',
      'dark-reign',
      'siege',
      'fear-itself',
      'avengers-vs-xmen',
      'ultimate',
      'infinity',
      'original-sin',
      'axis',
      'secret-wars',
      'civil-war-2',
      'inhumans-vs-xmen',
      'secret-empire',
      'infinity-wars',
      'war-of-the-realms',
      'houseofx',
      'king-in-black',
      'devilsreign',
      'judgmentday',
      'fallofx',
    ],
  },
  {
    name: 'Age of Krakoa',
    slug: 'ageofkrakoa',
    url: `${BASE_URL}/ageofkrakoa`,
    // Age of Krakoa is a single long page (no sub-events to scrape separately)
    events: [],
    isStandalone: true,
  },
];

const OUTPUT_FILE = 'continuity-database.json';
const SCRAPE_DELAY = 1500; // ms between requests (polite scraping)

module.exports = {
  BASE_URL,
  SECTIONS,
  OUTPUT_FILE,
  SCRAPE_DELAY,
};
