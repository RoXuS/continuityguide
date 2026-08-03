import {LitElement, html, css} from 'lit';
import {state} from 'lit/decorators.js';
import {type Event as EventType, type TimelineEntry} from '../db.js';

/**
 * Display a single event with its timeline and comic list
 */
export class ContinuityEventView extends LitElement {
  @state() event: EventType | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
  }

  override render() {
    if (!this.event) {
      return html`
        <div class="empty-state">
          <p>Select an event from the sidebar to start reading</p>
        </div>
      `;
    }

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

        ${this.event.timeline?.length > 0 ? html`
          <div class="timeline">
            <h2 class="timeline-heading">Reading Order</h2>
            ${this.event.timeline.map((entry, i) => this._renderTimelineEntry(entry, i))}
          </div>
        ` : html`
          <p class="no-timeline">No timeline data available for this event.</p>
        `}
      </div>
    `;
  }

  private _renderTimelineEntry(entry: TimelineEntry, _index: number) {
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
            ${entry.comics.map(comic => html`
              <li class="comic-item">
                ${comic.deepLink
                  ? html`<a href="${comic.deepLink}" target="_blank" rel="noopener" class="comic-link">${comic.title}</a>`
                  : comic.title
                }
              </li>
            `)}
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
      padding-left: 12px;
      position: relative;
    }

    .comic-item::before {
      content: '•';
      position: absolute;
      left: 0;
      color: #352245;
    }

    .comic-link {
      color: #f09467;
      text-decoration: none;
      cursor: pointer;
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
  `;
}

customElements.define('continuity-event-view', ContinuityEventView);
