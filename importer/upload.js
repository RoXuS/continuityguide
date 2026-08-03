const { getAdmin } = require('./firebase-admin.config');

function hashString(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h = ((h << 5) - h) + ch;
    h |= 0;
  }
  return Math.abs(h).toString(36);
}

function comicIdFromTitle(eventId, entryId, title) {
  return hashString(`${eventId}/${entryId}/${title}`);
}

/**
 * Generate a unique entry ID that includes the comic titles
 * to avoid collisions when dateRange + arcName are identical.
 */
function entryIdFromData(eventId, dateRange, arcName, comics) {
  const comicKey = comics && comics.length > 0
    ? comics.map(c => c.title).sort().join('|')
    : '';
  return hashString(`${eventId}/${dateRange}/${arcName || 'no-arc'}/${comicKey}`);
}

/**
 * Clean ALL existing data from Firestore before upload.
 * Firestore cascade-deletes subcollections when top-level docs are deleted,
 * so we just delete section docs directly — no need to walk the tree.
 */
async function cleanupExistingData(db) {
  const sectionsSnap = await db.collection('sections_root').get();
  const deletePromises = sectionsSnap.docs.map(doc => doc.ref.delete());
  await Promise.all(deletePromises);
}

/**
 * Upload the database to Firestore using the nested sub-collection structure:
 *   sections_root/{sectionSlug}/events/{eventId}/
 *     { event data }
 *     sub-collection entries/{entryId}/
 *       { entry data }
 *       sub-collection comics/{comicId}/
 *         { title, deepLink, comicIndex }
 *
 * Always cleans existing data first to ensure idempotency.
 * Writes are batched (500 max per batch) for performance.
 */
async function uploadToFirestore(database) {
  const admin = getAdmin();
  const db = admin.firestore();

  // Clean ALL existing data first (cascade delete)
  await cleanupExistingData(db);

  let sectionCount = 0;
  let eventCount = 0;

  // Upload sections and events in batches
  for (const [sectionKey, section] of Object.entries(database.sections)) {
    sectionCount++;

    // 1. Section document
    const sectionRef = db.collection('sections_root').doc(sectionKey);
    await sectionRef.set({
      name: section.name,
      url: section.url,
      type: section.type || 'multi-event',
      eventCount: section.eventCount || 0,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    // 2. Events under sections_root/{sectionKey}/events/{eventId}
    // Standalone sections (e.g. Age of Krakoa) have timeline directly on the section
    if (section.type === 'standalone' && section.timeline) {
      const eventId = sectionKey === 'age-of-krakoa' ? 'age-of-krakoa' : 'standalone';

      // Event doc
      const eventRef = db.collection('sections_root').doc(sectionKey).collection('events').doc(eventId);
      await eventRef.set({
        title: section.title || 'AGE OF KRAKOA',
        dateRange: '2019 - 2024',
        description: section.description || '',
        section: sectionKey,
        eventSlug: eventId,
        eventName: section.title || 'AGE OF KRAKOA',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      // Entries and comics
      const batch = db.batch();
      for (let idx = 0; idx < section.timeline.length; idx++) {
        const entry = section.timeline[idx];
        const entryId = entryIdFromData(eventId, entry.dateRange, entry.arcName, entry.comics);

        const entryRef = db.collection('sections_root').doc(sectionKey).collection('events').doc(eventId).collection('entries').doc(entryId);
        batch.set(entryRef, {
          dateRange: entry.dateRange,
          arcName: entry.arcName,
          multipleArcs: entry.multipleArcs || [],
          coverImage: entry.coverImage || null,
          collectorNotes: entry.collectorNotes || null,
          entryIndex: idx,
        });

        if (entry.comics && entry.comics.length > 0) {
          for (let cIdx = 0; cIdx < entry.comics.length; cIdx++) {
            const comic = entry.comics[cIdx];
            const comicId = comicIdFromTitle(eventId, entryId, comic.title);
            const comicRef = db.collection('sections_root').doc(sectionKey).collection('events').doc(eventId).collection('entries').doc(entryId).collection('comics').doc(comicId);
            batch.set(comicRef, {
              title: comic.title,
              deepLink: comic.deepLink || null,
              comicIndex: cIdx,
            });
          }
        }
      }
      await batch.commit();
      eventCount++;
      console.log(`  Uploaded standalone: ${section.name} (${section.timeline.length} entries)`);
      continue;
    }

    if (!section.events) continue;

    for (const event of section.events) {
      const eventId = `${sectionKey}-${event.eventSlug}`.replace(/\s+/g, '-').toLowerCase();

      // Event document
      const eventRef = db.collection('sections_root').doc(sectionKey).collection('events').doc(eventId);
      await eventRef.set({
        title: event.title,
        dateRange: event.dateRange,
        description: event.description || '',
        section: sectionKey,
        eventSlug: event.eventSlug,
        eventName: event.eventName || event.title,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      // 3. Entries and comics under entries/{entryId}/comics/{comicId}
      if (event.timeline && event.timeline.length > 0) {
        const batch = db.batch();

        for (let idx = 0; idx < event.timeline.length; idx++) {
          const entry = event.timeline[idx];
          const entryId = entryIdFromData(eventId, entry.dateRange, entry.arcName, entry.comics);

          // Entry document
          const entryRef = db.collection('sections_root').doc(sectionKey).collection('events').doc(eventId).collection('entries').doc(entryId);
          batch.set(entryRef, {
            dateRange: entry.dateRange,
            arcName: entry.arcName,
            multipleArcs: entry.multipleArcs || [],
            coverImage: entry.coverImage || null,
            collectorNotes: entry.collectorNotes || null,
            entryIndex: idx,
          });

          // Comics under entries/{entryId}/comics/{comicId}
          if (entry.comics && entry.comics.length > 0) {
            for (let cIdx = 0; cIdx < entry.comics.length; cIdx++) {
              const comic = entry.comics[cIdx];
              const comicId = comicIdFromTitle(eventId, entryId, comic.title);
              const comicRef = db.collection('sections_root').doc(sectionKey).collection('events').doc(eventId).collection('entries').doc(entryId).collection('comics').doc(comicId);
              batch.set(comicRef, {
                title: comic.title,
                deepLink: comic.deepLink || null,
                comicIndex: cIdx,
              });
            }
          }
        }

        await batch.commit();
      }

      eventCount++;
      console.log(`  Uploaded event ${eventCount}/${section.events.length}: ${event.eventSlug}`);
    }
  }

  console.log(`\n✅ Uploaded ${eventCount} events to Firestore (nested sub-collection structure)`);
  console.log(`   Sections: ${sectionCount}`);
  console.log(`   Generated: ${database.generatedAt}`);
  return { events: eventCount, sections: sectionCount, timestamp: database.generatedAt };
}

module.exports = { uploadToFirestore };
