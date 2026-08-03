import {LitElement, html, css} from 'lit';
import {state} from 'lit/decorators.js';
import {type Section} from './db.js';
import {type Event as EventType} from './db.js';
import {type User} from 'firebase/auth';
import './components/sidebar.js';
import './components/event-view.js';
import './components/admin-panel.js';
import {onAuthChange, signInWithGoogle, signOutUser} from './firebase.js';
import {getSections, getEvents} from './db.js';

/**
 * Main application web component
 */
export class ContinuityApp extends LitElement {
  @state() sections: Section[] = [];
  @state() events: EventType[] = [];
  @state() selectedEvent: EventType | null = null;
  @state() selectedSection: string | null = null;
  @state() user: User | null = null;
  @state() isAdmin: boolean = false;
  @state() loading: boolean = true;
  @state() error: string = '';

  override connectedCallback(): void {
    super.connectedCallback();
    
    // Listen for auth state
    onAuthChange((user) => {
      this.user = user;
      this.isAdmin = !!user;
    });

    // Load data
    void this._loadData();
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
      const order = { 'marvel-premodern': 0, 'marvel-modern': 1, 'ageofkrakoa': 2 };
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

  private _handleSectionSelect(e: Event): void {
    const detail = (e as unknown as CustomEvent<{id: string}>).detail;
    this.selectedSection = detail.id;
  }

  private _handleEventSelect(e: Event): void {
    const detail = (e as unknown as CustomEvent<EventType>).detail;
    this.selectedEvent = detail;
  }

  private _handleEventUpdated(): void {
    void this._loadData();
  }

  private _handleEventDeleted(): void {
    this.selectedEvent = null;
    void this._loadData();
  }

  override render() {
    return html`
      <div class="app">
        ${this._renderHeader()}
        
        <div class="main-layout">
          ${this._renderSidebar()}
          ${this._renderContent()}
        </div>
      </div>
    `;
  }

  private _renderHeader() {
    return html`
      <header class="header">
        <div class="header-content">
          <div class="logo-row">
            <img src="https://images.squarespace-cdn.com/content/v1/6173d5e5258ec8031d3d5f78/4c60b72e-519e-4814-88fc-aba43087a15c/COGU+Header.png?format=1500w" alt="Continuity Guide" class="header-logo" />
          </div>
          <nav class="nav">
            ${this.isAdmin ? html`
              <button class="btn btn-secondary" @click=${this._handleSignOut}>
                Sign Out
              </button>
            ` : html`
              <button class="btn btn-primary" @click=${this._handleSignIn}>
                Sign In with Google
              </button>
            `}
          </nav>
        </div>
      </header>
    `;
  }

  private _renderSidebar() {
    return html`
      <continuity-sidebar
        .sections=${this.sections}
        .events=${this.events}
        .selectedEventId=${this.selectedEvent?.id}
        .selectedSection=${this.selectedSection}
        @section-select=${this._handleSectionSelect}
        @event-select=${this._handleEventSelect}
      ></continuity-sidebar>
    `;
  }

  private _renderContent() {
    if (this.loading) {
      return html`<div class="content">Loading...</div>`;
    }

    if (this.error) {
      return html`<div class="content error">${this.error}</div>`;
    }

    if (this.isAdmin && this.selectedEvent) {
      return html`
        <div class="content">
          <continuity-event-view .event=${this.selectedEvent}></continuity-event-view>
          <continuity-admin-panel
            .event=${this.selectedEvent}
            @event-updated=${this._handleEventUpdated}
            @event-deleted=${this._handleEventDeleted}
          ></continuity-admin-panel>
        </div>
      `;
    }

    return html`
      <div class="content">
        <continuity-event-view .event=${this.selectedEvent}></continuity-event-view>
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
      border-bottom: 1px solid #f09467;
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
      max-height: 32px;
      width: auto;
      display: block;
    }

    .nav {
      display: flex;
      gap: 8px;
    }

    .main-layout {
      display: flex;
      flex: 1;
      overflow: hidden;
    }

    .content {
      flex: 1;
      overflow-y: auto;
      background: #352245;
    }

    .error {
      color: #f09467;
      padding: 24px;
      text-align: center;
    }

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
