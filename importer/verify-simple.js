const admin = require('./firebase-admin.config').getAdmin();
const fs = require('fs');

async function verify() {
  const database = JSON.parse(fs.readFileSync('../continuity-database.json', 'utf-8'));
  const db = admin.firestore();
  
  let allOk = true;
  let totalIssues = 0;
  
  let jsonTotalComics = 0;
  let jsonTotalEntries = 0;
  let jsonTotalCovers = 0;
  let fcTotalComics = 0;
  let fcTotalEntries = 0;
  let fcTotalCovers = 0;
  let fcTotalComicIdx = 0;
  let fcTotalComicIdxOk = 0;
  
  for (const [sectionKey, section] of Object.entries(database.sections)) {
    console.log(`\n=== ${section.name} (${sectionKey}, type=${section.type}) ===`);
    
    if (section.type === 'standalone') {
      const eventId = sectionKey === 'age-of-krakoa' ? 'age-of-krakoa' : 'standalone';
      const sectionRoot = db.collection('sections_root').doc(sectionKey);
      console.log(`  Standalone: eventId=${eventId}`);
      
      const entriesSnap = await sectionRoot.collection('events').doc(eventId).collection('entries').get();
      const jsonEntries = (section.timeline || []).length;
      jsonTotalEntries += jsonEntries;
      
      console.log(`  Firestore entries: ${entriesSnap.size}`);
      
      for (const entryDoc of entriesSnap.docs) {
        fcTotalEntries++;
        const ed = entryDoc.data();
        if (ed.coverImage) fcTotalCovers++;
        
        const cSnap = await entryDoc.ref.collection('comics').get();
        fcTotalComics += cSnap.size;
        
        const comics = cSnap.docs
          .map(d => ({ ...d.data(), id: d.id }))
          .sort((a, b) => (a.comicIndex ?? Infinity) - (b.comicIndex ?? Infinity));
        for (let c = 0; c < comics.length; c++) {
          if (comics[c].comicIndex !== undefined) {
            fcTotalComicIdx++;
            if (comics[c].comicIndex === c) fcTotalComicIdxOk++;
          }
        }
      }
      
      const jsonCovers = (section.timeline || []).filter(e => e.coverImage).length;
      const jsonComics = (section.timeline || []).reduce((s, e) => s + e.comics.length, 0);
      jsonTotalComics += jsonComics;
      jsonTotalCovers += jsonCovers;
      
      console.log(`  JSON: ${jsonEntries}e ${jsonComics}c ${jsonCovers} covers`);
      console.log(`  Firestore: ${fcTotalEntries}e ${fcTotalComics}c ${fcTotalCovers} covers, comicIdx ${fcTotalComicIdxOk}/${fcTotalComicIdx}`);
      continue;
    }
    
    // Multi-event section
    const sectionRef = db.collection('sections_root').doc(sectionKey);
    const eventsSnap = await sectionRef.collection('events').get();
    const jsonEvents = section.events || [];
    
    console.log(`  Events: ${eventsSnap.size}/${jsonEvents.length}`);
    
    for (const event of jsonEvents) {
      const eventId = `${sectionKey}-${event.eventSlug}`.replace(/\s+/g, '-').toLowerCase();
      const jsonEntries = event.timeline.length;
      const jsonComics = event.timeline.reduce((s, e) => s + e.comics.length, 0);
      const jsonCovers = event.timeline.filter(e => e.coverImage).length;
      jsonTotalEntries += jsonEntries;
      jsonTotalComics += jsonComics;
      jsonTotalCovers += jsonCovers;
      
      const evRef = sectionRef.collection('events').doc(eventId);
      const entriesSnap = await evRef.collection('entries').get();
      
      if (entriesSnap.size !== jsonEntries) {
        console.log(`  ❌ ${event.eventSlug}: ${jsonEntries}e JSON, ${entriesSnap.size} Firestore`);
        allOk = false;
        totalIssues++;
        continue;
      }
      
      // Sort by entryIndex
      const entries = entriesSnap.docs
        .map(d => ({ ...d.data(), id: d.id }))
        .sort((a, b) => (a.entryIndex ?? Infinity) - (b.entryIndex ?? Infinity));
      
      let seqOk = true;
      for (let i = 0; i < entries.length; i++) {
        if (entries[i].entryIndex !== i) {
          seqOk = false;
          allOk = false;
          totalIssues++;
        }
      }
      
      let evCovers = 0, evComics = 0, evComicIdxTotal = 0, evComicIdxOk = 0;
      for (const entryObj of entries) {
        if (entryObj.coverImage) evCovers++;
        
        const cSnap = await evRef.collection('entries').doc(entryObj.id).collection('comics').get();
        evComics += cSnap.size;
        fcTotalComics += cSnap.size;
        
        const comics = cSnap.docs
          .map(d => ({ ...d.data(), id: d.id }))
          .sort((a, b) => (a.comicIndex ?? Infinity) - (b.comicIndex ?? Infinity));
        for (let c = 0; c < comics.length; c++) {
          if (comics[c].comicIndex !== undefined) {
            evComicIdxTotal++;
            fcTotalComicIdx++;
            if (comics[c].comicIndex === c) {
              evComicIdxOk++;
              fcTotalComicIdxOk++;
            }
          }
        }
      }
      fcTotalCovers += evCovers;
      
      const label = seqOk ? '✓' : '⚠';
      console.log(`  ${label} ${event.eventSlug}: ${jsonEntries}e ✓, ${jsonComics}c/${evComics}, ${jsonCovers} covers/${evCovers}, comicIdx ${evComicIdxOk}/${evComicIdxTotal}`);
    }
  }
  
  console.log(`\n=== TOTALS ===`);
  console.log(`Entries: ${jsonTotalEntries} JSON, ${fcTotalEntries} Firestore`);
  console.log(`Comics: ${jsonTotalComics} JSON, ${fcTotalComics} Firestore`);
  console.log(`Covers: ${jsonTotalCovers} JSON, ${fcTotalCovers} Firestore`);
  console.log(`comicIndex: ${fcTotalComicIdxOk}/${fcTotalComicIdx} correct`);
  
  if (jsonTotalComics !== fcTotalComics) {
    console.log(`❌ Comic count mismatch!`);
    allOk = false;
    totalIssues++;
  }
  
  console.log(allOk ? '\n✅ All verified OK!' : `\n⚠️  ${totalIssues} issue(s) found`);
  process.exit(allOk ? 0 : 1);
}

verify().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
