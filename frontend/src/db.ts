import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase.js';

// ── Collections ──────────────────────────────────────────────────────
const SECTIONS_ROOT = 'sections_root';

// ── Types ────────────────────────────────────────────────────────────

export interface SectionData {
  name: string;
  url: string;
  type: 'multi-event' | 'standalone';
  eventCount: number;
  createdAt: unknown;
}

export interface Section extends SectionData {
  id: string;
}

export interface ComicEntry {
  title: string;
  deepLink: string | null;
  comicIndex: number;
}

export interface ComicWithId extends ComicEntry {
  id: string;  // unique ID from Firestore comic document (hash of title)
}

export interface TimelineEntry {
  id: string;
  dateRange: string;
  arcName: string | null;
  multipleArcs: string[] | null;
  comics: ComicEntry[];
  coverImage: string | null;
  collectorNotes: string | null;
  entryIndex?: number;
}

export interface EventData {
  title: string;
  dateRange: string;
  description: string;
  section: string;
  eventSlug: string;
  eventName: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Event {
  id: string;
  title: string;
  dateRange: string;
  description: string;
  section: string;
  eventSlug: string;
  eventName: string;
  createdAt: unknown;
  updatedAt: unknown;
}

// ── Hash helpers ─────────────────────────────────────────────────────

function hashString(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h = ((h << 5) - h) + ch;
    h |= 0; // Convert to 32bit int
  }
  return Math.abs(h).toString(36);
}

function comicIdFromTitle(eventId: string, entryId: string, title: string): string {
  return hashString(`${eventId}/${entryId}/${title}`);
}

/**
 * Generate a unique entry ID that includes the comic titles
 * to avoid collisions when dateRange + arcName are identical.
 */
function entryIdFromData(eventId: string, dateRange: string, arcName: string | null, comics: { title: string }[]): string {
  const comicKey = comics && comics.length > 0
    ? comics.map(c => c.title).sort().join('|')
    : '';
  return hashString(`${eventId}/${dateRange}/${arcName || 'no-arc'}/${comicKey}`);
}

// ── Section queries ──────────────────────────────────────────────────

export async function getSections(): Promise<Section[]> {
  const snap = await getDocs(collection(db, SECTIONS_ROOT));
  return snap.docs.map(d => ({ ...d.data(), id: d.id }) as Section);
}

// ── Event queries ────────────────────────────────────────────────────

/**
 * Get all events for a section from its sub-collection.
 */
export async function getEvents(sectionSlug: string): Promise<Event[]> {
  const eventsCol = collection(db, SECTIONS_ROOT, sectionSlug, 'events');
  const snap = await getDocs(eventsCol);
  return snap.docs.map(d => ({ ...d.data(), id: d.id }) as Event);
}

/**
 * Get a single event by ID — searches across all sections.
 */
export async function getEvent(eventId: string): Promise<Event> {
  const sectionsSnap = await getDocs(collection(db, SECTIONS_ROOT));
  for (const sectionSnap of sectionsSnap.docs) {
    const eventRef = doc(db, SECTIONS_ROOT, sectionSnap.id, 'events', eventId);
    const eventSnap = await getDoc(eventRef);
    if (eventSnap.exists()) {
      return { ...eventSnap.data(), id: eventSnap.id } as Event;
    }
  }
  throw new Error(`Event ${eventId} not found`);
}

/**
 * Get all timeline entries for an event from its sub-collection.
 */
export async function getEntries(sectionSlug: string, eventId: string): Promise<TimelineEntry[]> {
  const entriesCol = collection(db, SECTIONS_ROOT, sectionSlug, 'events', eventId, 'entries');
  const snap = await getDocs(entriesCol);
  return snap.docs.map(d => ({ ...d.data(), id: d.id }) as TimelineEntry);
}

/**
 * Get all comics for an entry from its sub-collection.
 * Each comic gets a unique `id` from its Firestore doc ID (hash of title).
 * Comics are sorted by `comicIndex` to preserve original scrape order.
 */
export async function getComics(sectionSlug: string, eventId: string, entryId: string): Promise<ComicWithId[]> {
  const comicsCol = collection(db, SECTIONS_ROOT, sectionSlug, 'events', eventId, 'entries', entryId, 'comics');
  const snap = await getDocs(comicsCol);
  return snap.docs
    .map(d => ({ ...d.data(), id: d.id }) as ComicWithId)
    .sort((a, b) => (a.comicIndex ?? Infinity) - (b.comicIndex ?? Infinity));
}

// ── Event CRUD ───────────────────────────────────────────────────────

/**
 * Update only the editable fields of an event.
 */
export async function updateEvent(eventId: string, sectionSlug: string, fields: Partial<EventData>): Promise<void> {
  const eventRef = doc(db, SECTIONS_ROOT, sectionSlug, 'events', eventId);
  const updates: Partial<EventData> = {};
  if (fields.title !== undefined) updates.title = fields.title;
  if (fields.dateRange !== undefined) updates.dateRange = fields.dateRange;
  if (fields.description !== undefined) updates.description = fields.description;
  if (fields.createdAt !== undefined) updates.createdAt = fields.createdAt;
  if (fields.updatedAt !== undefined) updates.updatedAt = fields.updatedAt;
  if (fields.section !== undefined) updates.section = fields.section;
  if (fields.eventSlug !== undefined) updates.eventSlug = fields.eventSlug;
  if (fields.eventName !== undefined) updates.eventName = fields.eventName;
  updates.updatedAt = serverTimestamp();
  await setDoc(eventRef, updates, { merge: true });
}

/**
 * Upsert event + entries + comics as nested sub-collections:
 *   sections_root/{sectionSlug}/events/{eventId}/...
 *   sub-coll entries/{entryId}/comics/{comicId}/...
 */

export async function upsertEvent(event: Event, timeline: TimelineEntry[]): Promise<void> {
  // Event doc under sections_root/{sectionSlug}/events/{eventId}
  const eventRef = doc(db, SECTIONS_ROOT, event.section, 'events', event.id);
  await setDoc(eventRef, {
    title: event.title,
    dateRange: event.dateRange,
    description: event.description,
    section: event.section,
    eventSlug: event.eventSlug,
    eventName: event.eventName,
    createdAt: event.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }, { merge: true });

  // Entry + comics
  for (let idx = 0; idx < timeline.length; idx++) {
    const entry = timeline[idx];
    const entryId = entryIdFromData(event.id, entry.dateRange, entry.arcName, entry.comics);
    const entryRef = doc(db, SECTIONS_ROOT, event.section, 'events', event.id, 'entries', entryId);
    await setDoc(entryRef, {
      dateRange: entry.dateRange,
      arcName: entry.arcName,
      multipleArcs: entry.multipleArcs,
      coverImage: entry.coverImage,
      collectorNotes: entry.collectorNotes,
      entryIndex: idx,
    }, { merge: true });

    // Comics
    for (let cIdx = 0; cIdx < entry.comics.length; cIdx++) {
      const comic = entry.comics[cIdx];
      const comicId = comicIdFromTitle(event.id, entryId, comic.title);
      const comicRef = doc(db, SECTIONS_ROOT, event.section, 'events', event.id, 'entries', entryId, 'comics', comicId);
      await setDoc(comicRef, {
        title: comic.title,
        deepLink: comic.deepLink,
        comicIndex: cIdx,
      }, { merge: true });
    }
  }
}

/**
 * Delete event + all entries + all comics (deep delete).
 */
export async function deleteEvent(eventId: string, sectionSlug: string): Promise<void> {
  const entriesSnap = await getDocs(collection(db, SECTIONS_ROOT, sectionSlug, 'events', eventId, 'entries'));
  for (const entryDoc of entriesSnap.docs) {
    // Comics
    const comicsSnap = await getDocs(collection(db, SECTIONS_ROOT, sectionSlug, 'events', eventId, 'entries', entryDoc.id, 'comics'));
    for (const c of comicsSnap.docs) {
      await deleteDoc(doc(db, SECTIONS_ROOT, sectionSlug, 'events', eventId, 'entries', entryDoc.id, 'comics', c.id));
    }
    // Entry
    await deleteDoc(doc(db, SECTIONS_ROOT, sectionSlug, 'events', eventId, 'entries', entryDoc.id));
  }
  // Event
  await deleteDoc(doc(db, SECTIONS_ROOT, sectionSlug, 'events', eventId));
}

// ── Section CRUD ─────────────────────────────────────────────────────

export async function upsertSection(section: Section): Promise<void> {
  await setDoc(doc(db, SECTIONS_ROOT, section.id), {
    name: section.name,
    url: section.url,
    type: section.type,
    eventCount: section.eventCount,
    createdAt: section.createdAt || serverTimestamp(),
  }, { merge: true });
}

export async function deleteSection(slug: string): Promise<void> {
  const events = await getEvents(slug);
  for (const e of events) await deleteEvent(e.id, slug);
  await deleteDoc(doc(db, SECTIONS_ROOT, slug));
}

// ── Reading Progress ─────────────────────────────────────────────────

/**
 * Sub-collection structure:
 *   sections_root/{sectionSlug}/events/{eventId}/users/{userId}.doc
 *   field: readingProgress = { [comicId]: boolean }
 *   field: updatedAt = serverTimestamp
 */
export async function getReadingProgress(eventId: string, sectionSlug: string, userId: string): Promise<Record<string, boolean>> {
  const ref = doc(db, SECTIONS_ROOT, sectionSlug, 'events', eventId, 'users', userId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return {};
  return snap.data().readingProgress || {};
}

export async function saveReadingProgress(eventId: string, sectionSlug: string, userId: string, progress: Record<string, boolean>): Promise<void> {
  const ref = doc(db, SECTIONS_ROOT, sectionSlug, 'events', eventId, 'users', userId);
  await setDoc(ref, {
    readingProgress: progress,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}
