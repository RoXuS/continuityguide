import {LitElement, html, css} from 'lit';
import {state} from 'lit/decorators.js';
import {classMap} from 'lit/directives/class-map.js';
import {type Section, type Event as EventType} from '../db.js';

/**
 * Navigation sidebar showing sections and their events
 */
export class ContinuitySidebar extends LitElement {
  @state() sections: Section[] = [];
  @state() events: EventType[] = [];
  @state() selectedEventId: string | null = null;
  @state() selectedSection: string | null = null;
  @state() expandedSections: string[] = [];

  override connectedCallback(): void {
    super.connectedCallback();
  }

  private _handleSectionClick(section: Section): void {
    const idx = this.expandedSections.indexOf(section.id);
    if (idx >= 0) {
      this.expandedSections = this.expandedSections.filter((_, i) => i !== idx);
    } else {
      this.expandedSections = [...this.expandedSections, section.id];
    }
    this.dispatchEvent(new CustomEvent('section-select', {
      detail: {id: section.id},
      bubbles: true,
      composed: true,
    }));
  }

  private _handleEventClick(event: EventType): void {
    this.dispatchEvent(new CustomEvent('event-select', {
      detail: event,
      bubbles: true,
      composed: true,
    }));
  }

  override render() {
    // Group events by section
    const sectionMap = new Map<string, EventType[]>();
    for (const event of this.events) {
      const sectionSlug = event.section || 'unknown';
      if (!sectionMap.has(sectionSlug)) {
        sectionMap.set(sectionSlug, []);
      }
      sectionMap.get(sectionSlug)!.push(event);
    }

    return html`
      <aside class="sidebar">
        <div class="sidebar-header">
          <img src="https://images.squarespace-cdn.com/content/v1/6173d5e5258ec8031d3d5f78/4c60b72e-519e-4814-88fc-aba43087a15c/COGU+Header.png?format=1500w" alt="Continuity Guide" class="sidebar-logo" />
        </div>

        ${this.sections.map(section => {
          const sectionEvents = sectionMap.get(section.id) || [];
          const isExpanded = this.expandedSections.includes(section.id);

          return html`
            <div class="section">
              <div
                class="section-header ${classMap({active: isExpanded || this.selectedSection === section.id})}"
                @click=${() => this._handleSectionClick(section)}
              >
                <span class="section-name">${section.name}</span>
                <span class="event-count">${sectionEvents.length}</span>
              </div>

              ${isExpanded ? html`
                <div class="events-list">
                  ${sectionEvents.map(event => {
                    const isSelected = this.selectedEventId === event.id;
                    return html`
                      <div
                        class="event-item ${classMap({selected: isSelected})}"
                        @click=${() => this._handleEventClick(event)}
                      >
                        ${event.eventName || event.title}
                      </div>
                    `;
                  })}
                </div>
              ` : ''}
            </div>
          `;
        })}
      </aside>
    `;
  }

  static override styles = css`
    :host {
      display: block;
      width: 100%;
      box-sizing: border-box;
    }

    .sidebar {
      width: 280px;
      height: 100%;
      background: #111111;
      border-right: 1px solid #352245;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
    }

    .sidebar-header {
      padding: 16px;
      border-bottom: 1px solid #352245;
    }

    .sidebar-logo {
      max-width: 160px;
      height: auto;
      display: block;
    }

    .section {
      border-bottom: 1px solid #352245;
    }

    .section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
      cursor: pointer;
      background: transparent;
      transition: background 0.15s;
    }

    .section-header:hover {
      background: #1c1c1c;
    }

    .section-header.active {
      background: #f0946720;
    }

    .section-name {
      font-size: 13px;
      font-weight: 500;
      color: #ffffff;
    }

    .event-count {
      font-size: 11px;
      color: #9988aa;
      background: #352245;
      padding: 2px 6px;
      border-radius: 10px;
    }

    .events-list {
      padding: 4px 0;
    }

    .event-item {
      padding: 8px 16px 8px 24px;
      font-size: 13px;
      color: #ffffff;
      cursor: pointer;
      transition: all 0.15s;
      border-left: 2px solid transparent;
    }

    .event-item:hover {
      background: #1c1c1c;
      color: #f09467;
    }

    .event-item.selected {
      background: #f0946715;
      color: #f09467;
      border-left-color: #f09467;
    }
  `;
}

customElements.define('continuity-sidebar', ContinuitySidebar);
