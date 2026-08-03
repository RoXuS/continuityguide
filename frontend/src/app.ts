import {LitElement, html, css} from 'lit';
import {state} from 'lit/decorators.js';
import {type Section} from './db.js';
import {type Event as EventType} from './db.js';
import {type User} from 'firebase/auth';
import './components/event-view.js';
import './components/admin-panel.js';
import {onAuthChange, signInWithGoogle, signOutUser} from './firebase.js';
import {getSections, getEvents, getEvent} from './db.js';
import page from 'page';

/**
 * Main application — flat layout like continuityguide.net
 * Uses page.js for routing:
 *   /  → home
 *   /event/:id → event detail
 */
export class ContinuityApp extends LitElement {
  @state() sections: Section[] = [];
  @state() events: EventType[] = [];
  @state() selectedEvent: EventType | null = null;
  @state() user: User | null = null;
  @state() isAdmin: boolean = false;
  @state() loading: boolean = true;
  @state() error: string = '';

  override connectedCallback(): void {
    super.connectedCallback();

    onAuthChange((user) => {
      this.user = user;
      this.isAdmin = !!user;
    });

    // page.js routes
    page('/', () => {
      this.selectedEvent = null;
      page.replaceState(null, '/');
      window.scrollTo({ top: 0 });
    });

    page('/event/:id', (ctx) => {
      const eventId = ctx.params.id;
      void this._navigateToEvent(eventId);
    });

    // Handle browser back/forward
    window.addEventListener('popstate', () => {
      this._restoreFromUrl();
    });

    // Load data + restore route on initial load
    void this._loadData().then(() => {
      this._restoreFromUrl();
    });

    // Start page.js routing
    page.start();
  }

  private async _restoreFromUrl(): Promise<void> {
    const pathname = window.location.pathname;

    if (pathname.startsWith('/event/')) {
      const eventId = pathname.split('/event/')[1];
      if (this.events.length > 0) {
        const found = this.events.find(e => e.id === eventId);
        if (found) {
          this.selectedEvent = found;
          return;
        }
      }
      // Event not in local cache — fetch from Firestore
      const event = await getEvent(eventId);
      if (event) {
        this.selectedEvent = event;
      }
    } else {
      this.selectedEvent = null;
    }
  }

  private async _navigateToEvent(eventId: string): Promise<void> {
    if (this.events.length > 0) {
      const found = this.events.find(e => e.id === eventId);
      if (found) {
        this.selectedEvent = found;
        window.scrollTo({ top: 0 });
        return;
      }
    }
    const event = await getEvent(eventId);
    if (event) {
      this.selectedEvent = event;
      window.scrollTo({ top: 0 });
    }
  }

  private async _loadData(): Promise<void> {
    this.loading = true;
    this.error = '';

    try {
      const [sections, events] = await Promise.all([
        getSections(),
        getEvents(),
      ]);

      // Enforce preferred order: Pre-Modern → Modern → Age of Krakoa
      const order: Record<string, number> = { 'marvel-premodern': 0, 'marvel-modern': 1, 'ageofkrakoa': 2 };
      sections.sort((a, b) => (order[a.id] ?? 99) - (order[b.id] ?? 99));

      this.sections = sections;
      this.events = events;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.error = `Failed to load data: ${message}`;
    } finally {
      this.loading = false;
    }
  }

  private async _handleSignIn(): Promise<void> {
    try {
      await signInWithGoogle();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.error = `Login failed: ${message}`;
    }
  }

  private async _handleSignOut(): Promise<void> {
    try {
      await signOutUser();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.error = `Sign out failed: ${message}`;
    }
  }

  private _handleEventSelect(event: EventType): void {
    this.selectedEvent = event;
    page(`/event/${event.id}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private _goBack(): void {
    this.selectedEvent = null;
    page('/');
    window.scrollTo({ top: 0 });
  }

  private _handleEventUpdated(): void {
    void this._loadData();
  }

  private _handleEventDeleted(): void {
    this.selectedEvent = null;
    page('/');
    void this._loadData();
  }

  override render() {
    return html`
      <div class="app">
        ${this._renderHeader()}
        ${this.selectedEvent ? this._renderEventView() : this._renderHome()}
      </div>
    `;
  }

  private _renderHeader() {
    return html`
      <header class="header">
        <div class="header-content">
          <div class="logo-row">
            <img
              src="https://images.squarespace-cdn.com/content/v1/6173d5e5258ec8031d3d5f78/4c60b72e-519e-4814-88fc-aba43087a15c/COGU+Header.png?format=1500w"
              alt="Continuity Guide"
              class="header-logo"
            />
          </div>
          <nav class="nav">
            ${this.isAdmin
              ? html`<button class="btn btn-secondary" @click=${this._handleSignOut}>Sign Out</button>`
              : html`<button class="btn btn-primary" @click=${this._handleSignIn}>Sign In with Google</button>`
            }
          </nav>
        </div>
      </header>
    `;
  }

  private _renderHome() {
    if (this.loading) return html`<div class="content content-loading"><div class="spinner"></div></div>`;
    if (this.error) return html`<div class="content content-error">${this.error}</div>`;

    return html`
      <main class="home-content">
        ${this.sections.map(section => {
          const sectionEvents = this.events.filter(e => e.section === section.id);
          if (sectionEvents.length === 0) return html``;

          return html`
            <section class="section-block">
              <div class="section-block-header">
                <h2 class="section-block-title">${section.name}</h2>
                <span class="section-block-count">${sectionEvents.length} events</span>
              </div>

              <div class="event-grid">
                ${sectionEvents.map(event => html`
                  <div class="event-card" @click=${() => this._handleEventSelect(event)}>
                    <div class="event-card-title">${event.eventName || event.title}</div>
                    <div class="event-card-date">${event.dateRange}</div>
                    ${event.description ? html`<div class="event-card-desc">${event.description.substring(0, 120)}...</div>` : ''}
                    <div class="event-card-footer">
                      <span class="comic-count">${event.timeline?.reduce((n, e) => n + e.comics?.length || 0, 0) || 0} comics</span>
                      <span class="arrow">→</span>
                    </div>
                  </div>
                `)}
              </div>
            </section>
          `;
        })}
      </main>
    `;
  }

  private _renderEventView() {
    if (!this.selectedEvent) return html``;

    return html`
      <div class="event-layout">
        <div class="event-breadcrumb">
          <button class="btn-back" @click=${this._goBack}>← Back to all events</button>
          <span class="breadcrumb-title">${this.selectedEvent.eventName || this.selectedEvent.title}</span>
        </div>

        <continuity-event-view .event=${this.selectedEvent}></continuity-event-view>

        ${this.isAdmin ? html`
          <continuity-admin-panel
            .event=${this.selectedEvent}
            @event-updated=${this._handleEventUpdated}
            @event-deleted=${this._handleEventDeleted}
          ></continuity-admin-panel>
        ` : ''}
      </div>
    `;
  }

  static override styles = css`
    :host {
      display: block;
      height: 100%;
    }

    .app {
      display: flex;
      flex-direction: column;
      height: 100%;
    }

    .header {
      background: #352245;
      border-bottom: 2px solid #f09467;
      position: sticky;
      top: 0;
      z-index: 100;
    }

    .header-content {
      max-width: 1400px;
      margin: 0 auto;
      padding: 12px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .logo-row {
      display: flex;
      align-items: center;
    }

    .header-logo {
      max-height: 36px;
      width: auto;
      display: block;
    }

    .nav {
      display: flex;
      gap: 8px;
    }

    .content {
      flex: 1;
      overflow-y: auto;
      background: #352245;
    }

    .content-loading {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 400px;
    }

    .spinner {
      width: 40px;
      height: 40px;
      border: 3px solid #352245;
      border-top: 3px solid #f09467;
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    .content-error {
      color: #f09467;
      padding: 24px;
      text-align: center;
    }

    /* ── Home layout ── */
    .home-content {
      max-width: 1200px;
      margin: 0 auto;
      padding: 32px 24px;
    }

    .section-block {
      margin-bottom: 48px;
    }

    .section-block-header {
      margin-bottom: 24px;
      padding-bottom: 12px;
      border-bottom: 2px solid #f09467;
      display: flex;
      align-items: baseline;
      gap: 12px;
    }

    .section-block-title {
      font-size: 24px;
      font-weight: 700;
      color: #ffffff;
      margin: 0;
    }

    .section-block-count {
      font-size: 14px;
      color: #9988aa;
    }

    .event-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 16px;
    }

    .event-card {
      background: #1c1c1c;
      border: 1px solid #352245;
      border-radius: 8px;
      padding: 20px;
      cursor: pointer;
      transition: all 0.2s;
    }

    .event-card:hover {
      border-color: #f09467;
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(240, 148, 103, 0.15);
    }

    .event-card-title {
      font-size: 16px;
      font-weight: 600;
      color: #ffffff;
      margin-bottom: 6px;
    }

    .event-card-date {
      font-size: 13px;
      color: #f09467;
      margin-bottom: 10px;
    }

    .event-card-desc {
      font-size: 13px;
      color: #9988aa;
      line-height: 1.5;
      margin-bottom: 12px;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .event-card-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 12px;
      border-top: 1px solid #352245;
    }

    .comic-count {
      font-size: 12px;
      color: #9988aa;
    }

    .arrow {
      font-size: 18px;
      color: #f09467;
    }

    /* ── Event detail layout ── */
    .event-layout {
      max-width: 1200px;
      margin: 0 auto;
      padding: 0 24px 48px;
    }

    .event-breadcrumb {
      padding: 20px 0;
      border-bottom: 1px solid #352245;
      margin-bottom: 24px;
    }

    .btn-back {
      background: transparent;
      border: 1px solid #352245;
      color: #f09467;
      padding: 6px 16px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      transition: all 0.15s;
    }

    .btn-back:hover {
      border-color: #f09467;
      background: #f0946720;
    }

    .breadcrumb-title {
      margin-left: 16px;
      font-size: 14px;
      color: #9988aa;
    }

    /* ── Shared ── */
    .btn {
      padding: 6px 12px;
      border: 1px solid #352245;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.15s;
    }

    .btn-primary {
      background: #f09467;
      color: #352245;
    }

    .btn-primary:hover {
      background: #f1914d;
    }

    .btn-secondary {
      background: #1c1c1c;
      color: #ffffff;
    }

    .btn-secondary:hover {
      background: #352245;
    }
  `;
}

customElements.define('continuity-app', ContinuityApp);
