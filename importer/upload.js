const { getAdmin } = require('./firebase-admin.config');

/**
 * Upload the entire database to Firestore with proper collection structure.
 * 
 * Collections:
 *   - sections/: {slug} -> {name, url, type}
 *   - events/: {eventId} -> {title, dateRange, description, section, eventSlug, eventName, timeline, readingLists, reviews}
 */
async function uploadToFirestore(database) {
  const admin = getAdmin();
  const db = admin.firestore();
  
  // Batch writes for efficiency
  const batch = db.batch();
  
  // Upload sections
  for (const [slug, section] of Object.entries(database.sections)) {
    const sectionRef = db.collection('sections').doc(slug);
    batch.set(sectionRef, {
      name: section.name,
      url: section.url,
      type: section.type,
      eventCount: section.eventCount || 0,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }
  
  // Upload events
  let eventCount = 0;
  for (const [sectionKey, section] of Object.entries(database.sections)) {
    if (section.events) {
      for (const event of section.events) {
        // Generate a stable eventId from slug
        const eventId = `${sectionKey}-${event.eventSlug}`.replace(/\s+/g, '-').toLowerCase();
        const eventRef = db.collection('events').doc(eventId);
        
        batch.set(eventRef, {
          title: event.title,
          dateRange: event.dateRange,
          description: event.description || '',
          section: sectionKey,
          eventSlug: event.eventSlug,
          eventName: event.eventName || event.title,
          timeline: event.timeline || [],
          readingLists: event.readingLists || [],
          reviews: event.reviews || [],
          coverImage: event.coverImage || null,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        eventCount++;
      }
    }
  }
  
  // Commit the batch
  await batch.commit();

  console.log(`\n✅ Uploaded ${eventCount} events to Firestore`);
  console.log(`   Database: ${database.generatedAt}`);
  return { events: eventCount, timestamp: database.generatedAt };
}

module.exports = { uploadToFirestore };
