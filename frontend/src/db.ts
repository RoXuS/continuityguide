import {
  collection,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  DocumentSnapshot,
  QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from './firebase.js';

// ── Types ──────────────────────────────────────────────────────────────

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
}

export interface TimelineEntry {
  dateRange: string;
  arcName: string | null;
  multipleArcs: string[] | null;
  comics: ComicEntry[];
  coverImage: string | null;
  collectorNotes: string | null;
}

export interface EventData {
  title: string;
  dateRange: string;
  description: string;
  section: string;
  eventSlug: string;
  eventName: string;
  timeline: TimelineEntry[];
  readingLists: unknown[];
  reviews: unknown[];
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Event extends EventData {
  id: string;
}

// ── Collections ──────────────────────────────────────────────────────
const SECTIONS_COLLECTION = 'sections';
const EVENTS_COLLECTION = 'events';

// ── Helpers ──────────────────────────────────────────────────────────

function snapshotToDocument<T>(snapshot: QueryDocumentSnapshot<DocumentData>): T & { id: string } {
  return { id: snapshot.id, ...snapshot.data() } as T & { id: string };
}

// ── Sections ─────────────────────────────────────────────────────────

/**
 * Get all sections
 */
export async function getSections(): Promise<Section[]> {
  const snapshot = await getDocs(collection(db, SECTIONS_COLLECTION));
  return snapshot.docs.map(snapshotToDocument<SectionData>);
}

/**
 * Get a single section by slug
 */
export async function getSection(slug: string): Promise<Section | null> {
  const ref = doc(db, SECTIONS_COLLECTION, slug);
  const snapshot: DocumentSnapshot<DocumentData> = await getDoc(ref);
  return snapshot.exists() ? snapshotToDocument<SectionData>(snapshot as QueryDocumentSnapshot<DocumentData>) : null;
}

// ── Events ───────────────────────────────────────────────────────────

/**
 * Get all events, optionally filtered by section
 */
export async function getEvents(sectionSlug: string | null = null): Promise<Event[]> {
  let q;

  if (sectionSlug) {
    q = query(collection(db, EVENTS_COLLECTION), where('section', '==', sectionSlug));
  } else {
    q = query(collection(db, EVENTS_COLLECTION));
  }

  const snapshot = await getDocs(q);
  const events = snapshot.docs.map(snapshotToDocument<EventData>);

  // Enforce preferred section order: Pre-Modern → Modern → Age of Krakoa
  const sectionOrder: Record<string, number> = { 'Marvel Pre-Modern': 0, 'Marvel Modern': 1 };
  // Map from slug to display name for sorting
  const slugToDisplay: Record<string, string> = {
    'marvel-premodern': 'Marvel Pre-Modern',
    'marvel-modern': 'Marvel Modern',
  };
  events.sort((a, b) => {
    const aKey = slugToDisplay[a.section ?? ''] ?? a.section ?? '';
    const bKey = slugToDisplay[b.section ?? ''] ?? b.section ?? '';
    const section = sectionOrder[aKey] - sectionOrder[bKey];
    if (section !== 0) return section;
    return a.dateRange.localeCompare(b.dateRange);
  });

  return events;
}

/**
 * Get a single event by its generated ID
 * ID format: {sectionKey}-{eventSlug} (e.g., "marvel-premodern-assemble")
 */
export async function getEvent(eventId: string): Promise<Event | null> {
  const ref = doc(db, EVENTS_COLLECTION, eventId);
  const snapshot: DocumentSnapshot<DocumentData> = await getDoc(ref);
  return snapshot.exists() ? snapshotToDocument<EventData>(snapshot as QueryDocumentSnapshot<DocumentData>) : null;
}

// ── Admin CRUD ───────────────────────────────────────────────────────

/**
 * Create or update an event (admin)
 */
export async function saveEvent(eventId: string, eventData: Partial<EventData>): Promise<void> {
  const ref = doc(db, EVENTS_COLLECTION, eventId);
  await setDoc(ref, {
    ...eventData,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

/**
 * Update an existing event (admin)
 */
export async function updateEvent(eventId: string, updates: Partial<EventData>): Promise<void> {
  const ref = doc(db, EVENTS_COLLECTION, eventId);
  await updateDoc(ref, {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Delete an event (admin)
 */
export async function deleteEvent(eventId: string): Promise<void> {
  await deleteDoc(doc(db, EVENTS_COLLECTION, eventId));
}

/**
 * Create or update a section (admin)
 */
export async function saveSection(slug: string, sectionData: Partial<SectionData>): Promise<void> {
  const ref = doc(db, SECTIONS_COLLECTION, slug);
  await setDoc(ref, {
    ...sectionData,
    createdAt: serverTimestamp(),
  }, { merge: true });
}

/**
 * Delete a section (admin) - cascading delete of events
 */
export async function deleteSection(slug: string): Promise<void> {
  // Delete all events in this section
  const events = await getEvents(slug);
  for (const event of events) {
    await deleteEvent(event.id);
  }
  // Delete the section document
  await deleteDoc(doc(db, SECTIONS_COLLECTION, slug));
}
