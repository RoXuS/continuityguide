const fs = require('fs').promises;
const path = require('path');
const { SECTIONS, OUTPUT_FILE } = require('./config');
const { initBrowser, scrapeEvent, scrapeStandalone, closeBrowser } = require('./scraper');
const { parseEventPage } = require('./parser');
const { uploadToFirestore } = require('./upload');

/**
 * Main orchestrator:
 * 1. Launch browser with single reusable page
 * 2. For each Marvel section, scrape events from config directly
 * 3. For standalone sections (Age of Krakoa), scrape the page with scroll
 * 4. Combine all data into a single JSON database
 * 5. Upload to Firestore (optional, requires FIREBASE_SERVICE_ACCOUNT env)
 */
async function main() {
  console.log('🦾 Continuity Guide Scraper — Marvel Edition');
  console.log('='.repeat(50));

  const database = {
    generatedAt: new Date().toISOString(),
    sourceUrl: 'https://www.continuityguide.net',
    sections: {},
  };

  try {
    await initBrowser();
    console.log('✅ Browser launched\n');

    for (let i = 0; i < SECTIONS.length; i++) {
      const section = SECTIONS[i];
      console.log(`📦 Section ${i + 1}/${SECTIONS.length}: ${section.name}`);
      console.log('-'.repeat(50));

      if (section.isStandalone) {
        // Age of Krakoa: single long page — scroll to load all lazy content
        console.log(`  Scraping standalone page ${section.url}...`);
        const data = await scrapeStandalone(section.url, parseEventPage);
        database.sections[section.slug] = {
          name: section.name,
          url: section.url,
          type: 'standalone',
          ...data,
        };
        console.log(`  ✅ Scraped: ${data.title || 'N/A'}`);
        console.log(`     Timeline entries: ${data.timeline?.length || 0}\n`);
      } else {
        // Marvel sections: use events from config directly
        console.log(`  Using ${section.events.length} events from config...`);

        const allEvents = section.events.map((slug) => ({
          slug,
          name: slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
          url: `https://www.continuityguide.net/${slug}`,
        }));

        const events = [];
        for (let j = 0; j < allEvents.length; j++) {
          const event = allEvents[j];
          console.log(`  [${j + 1}/${allEvents.length}] Scraping "${event.name}" (${event.slug})...`);
          try {
            const data = await scrapeEvent(event.url, parseEventPage);
            data.eventSlug = event.slug;
            data.eventName = event.name;
            data.section = section.name;
            events.push(data);
            console.log(`    ✅ ${data.title || 'N/A'} | Timeline: ${data.timeline?.length || 0}`);
          } catch (err) {
            console.log(`    ❌ Failed: ${err.message.slice(0, 100)}`);
          }
        }

        database.sections[section.slug] = {
          name: section.name,
          url: section.url,
          type: 'multi-event',
          eventCount: events.length,
          events,
        };
      }

      console.log(`  ✅ ${section.name} complete\n`);
    }

    // Write the database to JSON
    console.log('💾 Writing database...');
    const outputPath = path.join(__dirname, OUTPUT_FILE);
    const json = JSON.stringify(database, null, 2);
    await fs.writeFile(outputPath, json, 'utf-8');

    // Print summary
    console.log('\n' + '='.repeat(50));
    console.log('🎉 Scraping complete!');
    console.log(`   Output: ${outputPath}`);
    console.log(`   Size: ${(json.length / 1024).toFixed(1)} KB`);
    console.log(`   Sections: ${Object.keys(database.sections).length}`);
    for (const [slug, section] of Object.entries(database.sections)) {
      if (section.type === 'multi-event') {
        console.log(`     - ${section.name}: ${section.eventCount} events`);
      } else {
        console.log(`     - ${section.name}: 1 standalone page (${section.timeline?.length || 0} timeline entries)`);
      }
    }

    // Upload to Firestore (if emulator or credentials available)
    const emulatorMode = process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_EMULATOR_HUB;
    const prodCredentials = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_CREDENTIAL_PATH;

    if (emulatorMode || prodCredentials) {
      const target = emulatorMode ? `emulator @ ${emulatorMode}` : 'production';
      console.log(`\n📤 Uploading to Firestore (${target})...`);
      try {
        const result = await uploadToFirestore(database);
        if (emulatorMode) {
          console.log('💡 Data persists as long as the emulator keeps running.');
          console.log('   Run `npm run emulator:start` with --import ./emulator-data to load saved data.');
        }
      } catch (uploadErr) {
        console.error('⚠️  Firestore upload failed:', uploadErr.message);
      }
    } else {
      console.log('\n💡 Tip: Set FIREBASE_EMULATOR_HUB=localhost:4000 for local upload');
      console.log('   Or set FIREBASE_SERVICE_ACCOUNT for production upload');
    }
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  } finally {
    await closeBrowser();
    console.log('🔒 Browser closed');
  }
}

main();
