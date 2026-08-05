import { LitElement, html, css } from 'lit';
import { state } from 'lit/decorators.js';
import { type Event as EventType, type TimelineEntry, type ComicWithId, getEntries, getComics, getReadingProgress, saveReadingProgress } from '../db.js';
import { onAuthChange, type User } from '../firebase.js';

/**
 * Display a single event with its timeline and comic list.
 * Each comic gets a read/unread checkbox persisted in Firestore.
 */
export class ContinuityEventView extends LitElement {
  @state() event: EventType | null = null;
  @state() user: User | null = null;
  @state() readingProgress: Record<string, boolean> = {};
  @state() saving: boolean = false;
  @state() timeline: TimelineEntry[] = [];
  @state() loading: boolean = true;

  override connectedCallback(): void {
    super.connectedCallback();
    onAuthChange((u) => {
      this.user = u;
    });
  }

  protected override updated(changed: Map<string, unknown>): void {
    super.updated(changed);
    if (changed.has('event') && this.event) {
      void this._loadData();
    }
  }

  private async _loadData(): Promise<void> {
    if (!this.event) return;
    this.loading = true;
    try {
      const sectionSlug = this.event.section;
      if (!sectionSlug) {
        throw new Error('Event missing section field');
      }

      // Load entries
      const eventId = this.event.id;
      let entries = await getEntries(sectionSlug, eventId);

      // Sort entries by entryIndex (preserves the order from the JSON source)
      entries.sort((a, b) => (a.entryIndex ?? Infinity) - (b.entryIndex ?? Infinity));
      this.timeline = entries;

      // Load comics for each entry in parallel
      const entriesWithComics: (TimelineEntry & { comics: ComicWithId[] })[] = await Promise.all(
        entries.map(async entry => {
          const comics = await getComics(sectionSlug, eventId, entry.id);
          return { ...entry, comics } as TimelineEntry & { comics: ComicWithId[] };
        })
      );
      this.timeline = entriesWithComics;

      // Load reading progress
      if (this.user) {
        const raw = await getReadingProgress(this.event.id, sectionSlug, this.user.uid);
        this.readingProgress = raw;
      }
    } catch (err) {
      console.error('[event-view] load error:', err);
    } finally {
      this.loading = false;
    }
  }

  private async _toggleComic(comicId: string): Promise<void> {
    if (!this.event || !this.user) return;

    const sectionSlug = this.event.section;
    if (!sectionSlug) return;

    this.readingProgress = { ...this.readingProgress };
    if (this.readingProgress[comicId]) {
      delete this.readingProgress[comicId];
    } else {
      this.readingProgress[comicId] = true;
    }

    this.saving = true;
    try {
      await saveReadingProgress(this.event.id, sectionSlug, this.user.uid, this.readingProgress);
    } catch (err) {
      console.error('[event-view] save error:', err);
    } finally {
      this.saving = false;
    }
  }

  private _isRead(comicId: string): boolean {
    return !!this.readingProgress[comicId];
  }

  private _totalComics(): number {
    return this.timeline.reduce(
      (sum, e) => sum + (e.comics?.length || 0), 0
    );
  }

  private _totalRead(): number {
    return Object.values(this.readingProgress).reduce(
      (sum, v) => sum + (v ? 1 : 0), 0
    );
  }

  private _lastCheckedEntry(): { entryIndex: number; comicIndex: number } | null {
    const comicIds = Object.keys(this.readingProgress).filter(id => this.readingProgress[id]);
    if (comicIds.length === 0) return null;

    for (const entry of this.timeline) {
      const comics = (entry as unknown as { comics?: ComicWithId[] }).comics;
      if (!comics) continue;
      for (let i = 0; i < comics.length; i++) {
        if (comicIds.includes(comics[i].id)) {
          return { entryIndex: this.timeline.indexOf(entry), comicIndex: i };
        }
      }
    }
    return null;
  }

  private _scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private _scrollToLastChecked(): void {
    const last = this._lastCheckedEntry();
    if (!last) return;

    const entries = this.shadowRoot!.querySelectorAll('.timeline-entry');
    if (entries[last.entryIndex]) {
      (entries[last.entryIndex] as HTMLElement).scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }

  private _hasReadAny(): boolean {
    return Object.values(this.readingProgress).some(Boolean);
  }

  override render() {
    if (!this.event) {
      return html`
        <div class="empty-state">
          <p>Select an event from the sidebar to start reading</p>
        </div>
      `;
    }

    if (this.loading) {
      return html`<div class="loading">Loading…</div>`;
    }

    const total = this._totalComics();
    const read = this._totalRead();
    const progressText = total > 0
      ? html`<span class="progress-badge">${read}/${total}</span>`
      : '';

    return html`
      <div class="event-view">
        <div class="event-header">
          <h1 class="event-title">${this.event.title}</h1>
          ${this.event.dateRange ? html`
            <p class="event-date">${this.event.dateRange}</p>
          ` : ''}
        </div>

        ${this.event.description ? html`
          <div class="event-description">
            ${this.event.description}
          </div>
        ` : ''}

        ${total > 0 ? html`
          <div class="progress-bar">
            <span class="progress-label">Reading progress</span>
            ${progressText}
            ${this.saving ? html`<span class="saving">…saving</span>` : ''}
          </div>
        ` : ''}

        ${this.timeline?.length > 0 ? html`
          <div class="timeline">
            <h2 class="timeline-heading">Reading Order</h2>
            ${this.timeline.map((entry) => this._renderTimelineEntry(entry))}
          </div>
        ` : html`
          <p class="no-timeline">No timeline data available for this event.</p>
        `}
      </div>

      ${this._hasReadAny() ? html`
        <nav class="nav-bar">
          <button class="nav-btn" @click=${this._scrollToTop} title="Go to top">↑ Top</button>
          <button class="nav-btn" @click=${this._scrollToLastChecked} title="Go to last read comic">↓ Last read</button>
        </nav>
      ` : ''}
    `;
  }

  private _renderTimelineEntry(entry: TimelineEntry) {
    return html`
      <div class="timeline-entry">
        ${entry.coverImage ? html`
          <div class="entry-cover">
            <img src="${entry.coverImage}" alt="" loading="lazy" />
          </div>
        ` : ''}

        ${entry.dateRange ? html`
          <div class="entry-date">${entry.dateRange}</div>
        ` : ''}

        ${entry.arcName ? html`
          <div class="entry-arc">${entry.arcName}</div>
        ` : ''}

        ${entry.multipleArcs && entry.multipleArcs.length > 0 ? html`
          <div class="entry-arcs">
            ${entry.multipleArcs.map(arc => html`
              <span class="arc-tag">${arc}</span>
            `)}
          </div>
        ` : ''}

        ${entry.comics?.length > 0 ? html`
          <ul class="comic-list">
            ${(entry.comics as unknown as ComicWithId[]).map((comic) => {
              const comicId = comic.id;
              const read = this._isRead(comicId);
              const disabled = !this.user;
              return html`
                <li class="comic-item">
                  <div class="checkbox-wrapper">
                    <input
                      type="checkbox"
                      class="read-checkbox"
                      ?checked=${read}
                      ?disabled=${disabled}
                      @change=${() => void this._toggleComic(comicId)}
                    />
                    ${disabled ? html`<span class="checkbox-tooltip">Sign in to track</span>` : ''}
                  </div>
                  ${comic.deepLink
                    ? html`<a href="${comic.deepLink}" target="_blank" rel="noopener" class="comic-link ${read ? 'read' : ''}">${comic.title}</a>`
                    : html`<span class="comic-title ${read ? 'read' : ''}">${comic.title}</span>`
                  }
                </li>
              `;
            })}
          </ul>
        ` : ''}

        ${entry.collectorNotes ? html`
          <div class="collector-notes">
            ℹ️ ${entry.collectorNotes}
          </div>
        ` : ''}
      </div>
    `;
  }

  static override styles = css`
    :host {
      display: block;
      max-width: 900px;
      width: 100%;
      box-sizing: border-box;
      margin: 0 auto;
      padding: 24px;
    }

    .empty-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: #9988aa;
    }

    .event-header {
      margin-bottom: 24px;
      padding-bottom: 16px;
      border-bottom: 1px solid #1c1c1c;
    }

    .event-title {
      font-size: 28px;
      font-weight: 700;
      color: #ffffff;
      margin-bottom: 8px;
    }

    .event-date {
      font-size: 14px;
      color: #9988aa;
    }

    .event-description {
      font-size: 15px;
      line-height: 1.6;
      color: #ffffff;
      margin-bottom: 32px;
      padding: 16px;
      background: #1c1c1c;
      border-radius: 6px;
    }

    .progress-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      background: #1c1c1c;
      border-radius: 6px;
      border: 1px solid #352245;
      margin-bottom: 16px;
      font-size: 13px;
    }

    .progress-label {
      color: #9988aa;
      font-weight: 500;
    }

    .progress-badge {
      color: #f09467;
      font-weight: 600;
    }

    .saving {
      color: #9988aa;
      font-style: italic;
      margin-left: auto;
    }

    .timeline-heading {
      font-size: 18px;
      font-weight: 600;
      color: #ffffff;
      margin-bottom: 16px;
    }

    .timeline {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .timeline-entry {
      padding: 16px;
      background: #1c1c1c;
      border-radius: 6px;
      border: 1px solid #352245;
    }

    .entry-cover {
      margin-bottom: 12px;
    }

    .entry-cover img {
      max-width: 100%;
      height: auto;
      border-radius: 4px;
      display: block;
    }

    .entry-date {
      font-size: 12px;
      font-weight: 600;
      color: #f09467;
      margin-bottom: 4px;
    }

    .entry-arc {
      font-size: 16px;
      font-weight: 500;
      color: #ffffff;
      margin-bottom: 8px;
    }

    .entry-arcs {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 8px;
    }

    .arc-tag {
      font-size: 13px;
      color: #f09467;
      background: #f0946720;
      padding: 2px 8px;
      border-radius: 4px;
    }

    .comic-list {
      list-style: none;
      padding: 0;
      margin: 8px 0;
    }

    .comic-item {
      font-size: 14px;
      color: #ffffff;
      padding: 4px 0;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .read-checkbox {
      width: 16px;
      height: 16px;
      accent-color: #f09467;
      cursor: pointer;
      flex-shrink: 0;
      opacity: 0.6;
      transition: opacity 0.15s;
    }

    .read-checkbox:checked {
      opacity: 1;
    }

    .read-checkbox:disabled {
      cursor: default;
      opacity: 0.25;
    }

    .checkbox-wrapper {
      position: relative;
      display: inline-flex;
      flex-shrink: 0;
    }

    .checkbox-tooltip {
      position: absolute;
      left: 24px;
      top: 50%;
      transform: translateY(-50%);
      background: #1c1c1c;
      border: 1px solid #f09467;
      color: #f09467;
      font-size: 11px;
      padding: 2px 8px;
      border-radius: 4px;
      white-space: nowrap;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.15s;
      z-index: 10;
    }

    .checkbox-wrapper:hover .checkbox-tooltip {
      opacity: 1;
    }

    .comic-title {
      color: #ffffff;
      transition: opacity 0.15s;
      max-width: 100%;
      overflow-wrap: break-word;
      word-break: break-word;
    }

    .comic-title.read {
      text-decoration: line-through;
      color: #9988aa;
      opacity: 0.7;
    }

    .comic-link {
      color: #f09467;
      text-decoration: none;
      cursor: pointer;
      transition: opacity 0.15s;
      max-width: 100%;
      overflow-wrap: break-word;
      word-break: break-word;
    }

    .comic-link.read {
      text-decoration: line-through;
      color: #9988aa;
      opacity: 0.7;
    }

    .comic-link:hover {
      color: #f1914d;
      text-decoration: underline;
    }

    .collector-notes {
      font-size: 12px;
      color: #9988aa;
      font-style: italic;
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid #352245;
    }

    .no-timeline {
      color: #9988aa;
      font-style: italic;
      text-align: center;
      padding: 40px;
    }

    .loading {
      text-align: center;
      color: #9988aa;
      padding: 40px;
    }

    /* ── Nav bar ── */
    .nav-bar {
      position: fixed;
      bottom: 24px;
      right: 24px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      z-index: 50;
    }

    .nav-btn {
      background: #1c1c1c;
      color: #f09467;
      border: 1px solid #f09467;
      border-radius: 8px;
      padding: 10px 16px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s;
      white-space: nowrap;
    }

    .nav-btn:hover {
      background: #f09467;
      color: #1c1c1c;
    }
  `;
}

customElements.define('continuity-event-view', ContinuityEventView);
