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
 * Upload the database to Firestore using the nested sub-collection structure:
 *   sections_root/{sectionSlug}/events/{eventId}/
 *     { event data }
 *     sub-collection entries/{entryId}/
 *       { entry data }
 *       sub-collection comics/{comicId}/
 *         { title, deepLink }
 */
async function uploadToFirestore(database) {
  const admin = getAdmin();
  const db = admin.firestore();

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
        for (const entry of event.timeline) {
          const entryId = hashString(`${eventId}/${entry.dateRange}/${entry.arcName || 'no-arc'}`);

          // Entry document
          const entryRef = db.collection('sections_root').doc(sectionKey).collection('events').doc(eventId).collection('entries').doc(entryId);
          await entryRef.set({
            dateRange: entry.dateRange,
            arcName: entry.arcName,
            multipleArcs: entry.multipleArcs || [],
            coverImage: entry.coverImage || null,
            collectorNotes: entry.collectorNotes || null,
          });

          // Comics under entries/{entryId}/comics/{comicId}
          if (entry.comics && entry.comics.length > 0) {
            for (const comic of entry.comics) {
              const comicId = comicIdFromTitle(eventId, entryId, comic.title);
              const comicRef = db.collection('sections_root').doc(sectionKey).collection('events').doc(eventId).collection('entries').doc(entryId).collection('comics').doc(comicId);
              await comicRef.set({
                title: comic.title,
                deepLink: comic.deepLink || null,
              });
            }
          }
        }
      }

      eventCount++;
    }
  }

  console.log(`\n✅ Uploaded ${eventCount} events to Firestore (nested sub-collection structure)`);
  console.log(`   Sections: ${sectionCount}`);
  console.log(`   Generated: ${database.generatedAt}`);
  return { events: eventCount, sections: sectionCount, timestamp: database.generatedAt };
}

module.exports = { uploadToFirestore };
