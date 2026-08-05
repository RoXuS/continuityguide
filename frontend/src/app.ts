import {LitElement, html, css} from 'lit';
import {state} from 'lit/decorators.js';
import {type Section} from './db.js';
import {type Event as EventType} from './db.js';
import {type User} from 'firebase/auth';
import './components/event-view.js';
import './components/admin-panel.js';
import './components/sidebar.js';
import {onAuthChange, signIn, signOutUser} from './firebase.js';
import {getSections, getEvents, getEvent} from './db.js';
import page from 'page';

/**
 * Original scrape order per section — matches continuityguide.net config.js.
 * Used to sort events in the same order as the source site.
 */
const SCRAPE_ORDER: Record<string, string[]> = {
  'marvel-premodern': [
    'assemble', 'kreeskrullwar', 'kangwar', 'phoenixsaga',
    'secretwars80s', 'secretwars2', 'inferno', 'infinity-gauntlet',
    'infinity-war', 'age-of-apocalypse', 'onslaught', 'heroesreborn',
    'maximumsecurity', 'kangdynasty', 'planetx-premodern',
  ],
  'marvel-modern': [
    'prologue', 'planetx', 'disassembled', 'house-of-m',
    'civil-war', 'world-war-hulk', 'secret-invasion', 'dark-reign',
    'siege', 'fear-itself', 'avengers-vs-xmen', 'ultimate',
    'infinity', 'original-sin', 'axis', 'secret-wars',
    'civil-war-2', 'inhumans-vs-xmen', 'secret-empire',
    'infinity-wars', 'war-of-the-realms', 'houseofx',
    'king-in-black', 'devilsreign', 'judgmentday', 'fallofx',
  ],
};

function sortEvents(events: EventType[], sectionId: string): EventType[] {
  const order = SCRAPE_ORDER[sectionId];
  if (!order || order.length === 0) return events;
  return [...events].sort((a, b) => {
    const ai = order.indexOf(a.eventSlug ?? a.id);
    const bi = order.indexOf(b.eventSlug ?? b.id);
    if (ai >= 0 && bi >= 0) return ai - bi;
    if (ai >= 0) return -1;
    if (bi >= 0) return 1;
    return 0;
  });
}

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
  @state() selectedSection: string | null = null;
  @state() user: User | null = null;
  @state() isAdmin: boolean = false;
  @state() loading: boolean = true;
  @state() error: string = '';
  @state() showLoginDialog: boolean = false;
  @state() signInEmail: string = 'test@test.com';
  @state() signInPassword: string = 'testpassword';
  @state() authError: string = '';
  @state() signingIn: boolean = false;
  @state() sidebarOpen: boolean = false;

  override connectedCallback(): void {
    super.connectedCallback();

    // Listen for auth changes
    onAuthChange((user) => {
      this.user = user;
      this.isAdmin = !!user;
    });

    // page.js routes
    page('/', () => {
      this.selectedEvent = null;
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
      const sections = await getSections();

      // Enforce preferred order: Pre-Modern → Modern → Age of Krakoa
      const order: Record<string, number> = { 'marvel-premodern': 0, 'marvel-modern': 1, 'ageofkrakoa': 2 };
      sections.sort((a, b) => (order[a.id] ?? 99) - (order[b.id] ?? 99));

      this.sections = sections;

      // Load events for each section, preserving original scrape order
      const allEvents: EventType[] = [];
      for (const section of sections) {
        const sectionEvents = await getEvents(section.id);
        allEvents.push(...sortEvents(sectionEvents, section.id));
      }
      this.events = allEvents;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.error = `Failed to load data: ${message}`;
    } finally {
      this.loading = false;
    }
  }

  private async _handleSignIn(): Promise<void> {
    this.authError = '';
    this.signingIn = false;
    this.showLoginDialog = true;
  }

  private _closeLoginDialog(): void {
    this.showLoginDialog = false;
    this.authError = '';
    this.signingIn = false;
  }

  private async _doSignInWithGoogle(): Promise<void> {
    this.signingIn = true;
    this.authError = '';

    try {
      await signIn(this.signInEmail, this.signInPassword);
      // Sign-in succeeded — close the dialog
      this.showLoginDialog = false;
      this.signingIn = false;
      this.authError = '';
    } catch (err) {
      const { message } = err instanceof Error
        ? { message: err.message }
        : { message: String(err) };
      this.authError = message;
      this.signingIn = false;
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
        <div class="app-body">
          <div class="app-content ${this.sidebarOpen ? 'content-sidebar' : ''}">
            ${this.selectedEvent ? this._renderEventView() : this._renderHome()}
          </div>
        </div>
      </div>
      ${this.showLoginDialog ? this._renderLoginDialog() : ''}
      ${this.sidebarOpen ? html`<div class="sidebar-overlay" @click=${this._toggleSidebar}></div>` : ''}
      ${this.sidebarOpen ? this._renderSidebar() : ''}
    `;
  }

  private _renderSidebar() {
    return html`
      <div class="slide-sidebar">
        <continuity-sidebar
          style="height: 100%;"
          .sections=${this.sections}
          .events=${this.events}
          .selectedEventId=${this.selectedEvent?.id ?? null}
          .selectedSection=${this.selectedEvent?.section ?? null}
          @event-select=${(e: CustomEvent<EventType>) => this._handleEventSelect(e.detail)}
          @section-select=${(e: CustomEvent<{id: string}>) => {
            this.selectedSection = e.detail.id;
            this.sidebarOpen = true;
          }}
        ></continuity-sidebar>
      </div>
    `;
  }

  private _renderHeader() {
    return html`
      <header class="header">
        <div class="header-content">
          <div class="logo-row">
            <button class="hamburger-btn" @click=${this._toggleSidebar} aria-label="Toggle navigation">
              <svg width="22" height="16" viewBox="0 0 22 16" fill="none">
                <rect y="0" width="22" height="2" rx="1" fill="#f09467"/>
                <rect y="7" width="22" height="2" rx="1" fill="#f09467"/>
                <rect y="14" width="22" height="2" rx="1" fill="#f09467"/>
              </svg>
            </button>
            <img
              src="https://images.squarespace-cdn.com/content/v1/6173d5e5258ec8031d3d5f78/4c60b72e-519e-4814-88fc-aba43087a15c/COGU+Header.png?format=1500w"
              alt="Continuity Guide"
              class="header-logo"
            />
          </div>
          <nav class="nav">
            ${this.isAdmin
              ? html`<button class="btn btn-secondary" @click=${this._handleSignOut}>Sign Out</button>`
              : html`<button class="btn btn-primary" @click=${this._handleSignIn}>Sign</button>`
            }
          </nav>
        </div>
      </header>
    `;
  }

  private _toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  private _renderLoginDialog() {
    const isDev = import.meta.env.DEV;

    return html`
      <div class="dialog-overlay" @click=${this._closeLoginDialog}>
        <div class="dialog" @click=${(e: Event) => e.stopPropagation()}>
          <button class="dialog-close" @click=${this._closeLoginDialog}>&times;</button>
          <h3 class="dialog-title">Sign In</h3>
          ${isDev
            ? html`
                <p class="dialog-subtitle">Create a test user in the <a href="http://localhost:4001/auth" target="_blank" class="dialog-link">Firebase Emulator UI</a>, then sign in below.</p>
                <form class="dialog-form" @submit=${(e: Event) => { e.preventDefault(); this._doSignInWithGoogle(); }}>
                  <input
                    class="dialog-input"
                    type="email"
                    placeholder="Email"
                    .value=${this.signInEmail}
                    @input=${(e: Event) => { this.signInEmail = (e.target as HTMLInputElement).value; }}
                    required
                  />
                  <input
                    class="dialog-input"
                    type="password"
                    placeholder="Password"
                    .value=${this.signInPassword}
                    @input=${(e: Event) => { this.signInPassword = (e.target as HTMLInputElement).value; }}
                    required
                  />
                  <button type="submit" class="dialog-btn dialog-btn-submit" ?disabled=${this.signingIn}>
                    ${this.signingIn ? html`<span class="dialog-spinner"></span> Signing in…` : 'Sign In'}
                  </button>
                </form>
              `
            : html`
                <p class="dialog-subtitle">Click Google to sign in</p>
                <div class="dialog-buttons">
                  <button class="dialog-btn dialog-btn-google" @click=${this._doSignInWithGoogle} ?disabled=${this.signingIn}>
                    ${this.signingIn
                      ? html`<span class="dialog-spinner"></span> Signing in…`
                      : html`<svg class="google-icon" viewBox="0 0 48 48" role="img" aria-label="Google">
                          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v8.3h12.7c-.6 3-2.3 5.5-4.8 7.2l7.3 5.7c4.3-4 6.8-9.9 6.8-16.7z"/>
                          <path fill="#34A853" d="M24 46c3.2 0 6.2-.9 8.5-2.6l-7.3-5.7c-1.8.5-3.8.8-5.9.8-4.3 0-8-2.9-9.3-6.8l-7.3 5.7C4.5 42.2 13.6 46 24 46z"/>
                          <path fill="#FBBC05" d="M10.3 28.2c-1.2-2.3-1.9-4.9-1.9-7.7s.7-5.5 1.9-7.7l-7.3-5.7C.8 13.2 0 16.4 0 20.5s.8 7.3 2.9 9.9l7.3-5.7z"/>
                          <path fill="#EA4335" d="M24 9.4c2.3 0 4.6.2 6.7.8v3.5h-4.8c-1 2.8-3.2 5.1-5.9 6.6v3.8h7.5c4.4-4 6.9-9.9 6.9-15.6 0-.8 0-1.7-.1-2.5A9.4 9.4 0 0 0 24 9.4z"/>
                        </svg>
                        Google`
                    }
                  </button>
                </div>
              `
          }
          ${this.authError ? html`
            <div class="dialog-error" role="alert">
              <svg class="dialog-error-icon" viewBox="0 0 20 20" fill="currentColor">
                <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z" clip-rule="evenodd"/>
              </svg>
              <span>${this.authError}</span>
              <button class="dialog-error-dismiss" @click=${this._closeLoginDialog} title="Dismiss">&times;</button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  private _renderHome() {
    if (this.loading) return html`<div class="content content-loading"><div class="spinner"></div></div>`;
    if (this.error) return html`<div class="content content-error">${this.error}</div>`;

    return html`
      <main class="home-content">
        ${this._renderWelcome()}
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

  private _renderWelcome() {
    return html`
      <section class="welcome-section">
        <div class="welcome-hero">
          <img
            class="welcome-hero-img"
            src="https://images.squarespace-cdn.com/content/v1/6173d5e5258ec8031d3d5f78/4ef5d16c-6790-418e-8ec1-e42c6020c373/E63A92B5-FF27-4088-85E3-646A1F8DDB91.png"
            alt="Continuity Guide Banner"
          />
        </div>
        <div class="welcome-text">
          <h1 class="welcome-title">Welcome to the Continuity Guide (COGU)</h1>
          <p class="welcome-subtitle">Your guide through the DC and Marvel Comics!</p>
          <p class="welcome-body">
            COGU gives you the big (and small) DC and Marvel story, providing the best starting points
            with direct links to the great reading apps DC Infinite &amp; Marvel Unlimited.
          </p>
          <p class="welcome-body">
            This has been an ongoing passion project since early 2020, and until recently the focus was
            solely on Marvel Comics — in the autumn of last year I started the Discord server (which has
            grown to be fantastic) and now the community has introduced the DC guide! <em>— Tommy</em>
          </p>
          <h2 class="welcome-heading">This is what COGU includes:</h2>
          <ol class="welcome-list">
            <li>All essential issues for the big events.</li>
            <li>All essential issues for the main characters (story, development etc.)</li>
            <li>All the arcs that are generally considered the best/greats.</li>
            <li>All the issues needed to complete started threads and all issues needed for connectivity.</li>
          </ol>
          <h2 class="welcome-heading">COGU is constructed with these priorities in mind:</h2>
          <ol class="welcome-list">
            <li>Continuity, which means the order of the stories make narrative sense.</li>
            <li>Following release dates as close as possible as long as it's not breaking continuity.</li>
            <li>Events with Tie-Ins are best read when dividing titles to single issues as little as possible.</li>
            <li>Origin stories and flashback issues are mainly included at release dates.</li>
          </ol>
          <p class="welcome-body">
            The Marvel guide is divided into two eras — the Modern which starts in 1998 and the
            Pre-Modern which starts in 1961. The modern era is my recommended starting point. It's easy
            to get into and you don't have to have read anything before, I promise — just go with it :)
            If you still want to go 1961 and read the full thing, you got that option as well. You can
            always alternate between the two!
          </p>
          <p class="welcome-body">
            And here's the first standalone guide on COGU! This guide takes you through the entire
            Age of Krakoa, where Hickman leads an amazing team of writers and artists, pushing mutant
            society to the next level. It's a great era in X-Men history, and we highly recommend
            checking it out — whether you want to dive in directly with this guide or take the longer
            journey through the COGU main guides.
          </p>
        </div>
      </section>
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
      width: 100%;
      box-sizing: border-box;
    }

    .app {
      display: flex;
      flex-direction: column;
      height: 100%;
    }

    .app-body {
      display: flex;
      flex-direction: column;
      flex: 1;
      overflow-y: auto;
    }

    .sidebar-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.5);
      z-index: 50;
    }

    .slide-sidebar {
      position: fixed;
      top: 0;
      left: 0;
      width: 280px;
      height: 100dvh;
      z-index: 99;
      animation: slideIn 0.2s ease;
    }
    @keyframes slideIn {
      from { transform: translateX(-100%); }
      to { transform: translateX(0); }
    }

    .app-content {
      box-sizing: border-box;
      min-height: 0;
      max-width: 1200px;
      margin: 0 auto;
      width: 100%;
      padding: 32px 24px 48px;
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

    .hamburger-btn {
      background: transparent;
      border: none;
      cursor: pointer;
      padding: 4px;
      margin-right: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 4px;
      transition: background 0.15s;
    }

    .hamburger-btn:hover {
      background: #f0946720;
    }

    .sidebar-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.5);
      z-index: 49;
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
      width: 100%;
    }

    /* ── Welcome section ── */
    .welcome-section {
      margin-bottom: 48px;
    }

    .welcome-hero {
      margin-bottom: 32px;
    }

    .welcome-hero-img {
      width: 100%;
      height: auto;
      display: block;
      border-radius: 8px;
      object-fit: cover;
    }

    .welcome-text {
      max-width: 800px;
    }

    .welcome-title {
      font-size: 28px;
      font-weight: 700;
      color: #ffffff;
      margin: 0 0 8px;
      line-height: 1.3;
    }

    .welcome-subtitle {
      font-size: 18px;
      color: #f09467;
      margin: 0 0 20px;
      font-weight: 500;
    }

    .welcome-body {
      font-size: 15px;
      color: #c9d1d9;
      line-height: 1.7;
      margin: 0 0 16px;
    }

    .welcome-heading {
      font-size: 18px;
      font-weight: 600;
      color: #ffffff;
      margin: 28px 0 12px;
    }

    .welcome-list {
      margin: 0 0 20px;
      padding-left: 24px;
      font-size: 15px;
      color: #c9d1d9;
      line-height: 1.7;
    }

    .welcome-list li {
      margin-bottom: 6px;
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
      width: 100%;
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

    /* ── Login dialog ── */
    .dialog-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.7);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      animation: fadeIn 0.15s ease;
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    .dialog {
      background: #1c1c1c;
      border: 1px solid #352245;
      border-radius: 12px;
      padding: 32px;
      max-width: 360px;
      width: 90%;
      position: relative;
      animation: slideUp 0.2s ease;
    }

    @keyframes slideUp {
      from { opacity: 0; transform: translateY(16px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .dialog-close {
      position: absolute;
      top: 12px;
      right: 12px;
      background: transparent;
      border: none;
      color: #9988aa;
      font-size: 24px;
      cursor: pointer;
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 6px;
      transition: all 0.15s;
    }

    .dialog-close:hover {
      background: #352245;
      color: #ffffff;
    }

    .dialog-title {
      font-size: 22px;
      font-weight: 700;
      color: #ffffff;
      margin: 0 0 4px;
    }

    .dialog-subtitle {
      font-size: 13px;
      color: #9988aa;
      margin: 0 0 24px;
      line-height: 1.5;
    }

    .dialog-link {
      color: #f09467;
      text-decoration: underline;
    }

    .dialog-link:hover {
      color: #f1914d;
    }

    .dialog-form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .dialog-input {
      background: #352245;
      border: 1px solid transparent;
      border-radius: 8px;
      padding: 12px 16px;
      font-size: 14px;
      color: #ffffff;
      outline: none;
      transition: border-color 0.15s;
    }

    .dialog-input:focus {
      border-color: #f09467;
    }

    .dialog-input::placeholder {
      color: #665577;
    }

    .dialog-btn-submit {
      background: #f09467;
      color: #352245;
      border: none;
    }

    .dialog-btn-submit:hover {
      background: #f1914d;
    }

    .dialog-buttons {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .dialog-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 12px 20px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s;
      border: 1px solid #352245;
    }

    .dialog-btn-google {
      background: #ffffff;
      color: #1c1c1c;
      border: none;
    }

    .dialog-btn-google:hover {
      background: #f0f0f0;
    }

    .google-icon {
      width: 20px;
      height: 20px;
    }

    /* ── Loading spinner ── */
    .dialog-spinner {
      display: inline-block;
      width: 14px;
      height: 14px;
      border: 2px solid rgba(53, 34, 69, 0.3);
      border-top-color: currentColor;
      border-radius: 50%;
      animation: spin 0.6s linear infinite;
      margin-right: 6px;
      vertical-align: middle;
    }

    .dialog-btn-submit .dialog-spinner {
      border-color: rgba(60, 34, 69, 0.3);
      border-top-color: #1c1c1c;
    }

    /* ── Error banner ── */
    .dialog-error {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 20px;
      padding: 12px 14px;
      background: rgba(234, 67, 53, 0.1);
      border: 1px solid rgba(234, 67, 53, 0.3);
      border-radius: 8px;
      color: #ea4335;
      font-size: 13px;
      line-height: 1.5;
    }

    .dialog-error-icon {
      flex-shrink: 0;
      width: 16px;
      height: 16px;
      color: #ea4335;
    }

    .dialog-error span {
      flex: 1;
    }

    .dialog-error-dismiss {
      flex-shrink: 0;
      background: transparent;
      border: none;
      color: #ea4335;
      font-size: 18px;
      cursor: pointer;
      width: 24px;
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 4px;
      transition: background 0.15s;
    }

    .dialog-error-dismiss:hover {
      background: rgba(234, 67, 53, 0.15);
    }

    .dialog-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
      transform: none !important;
    }
  `;
}

customElements.define('continuity-app', ContinuityApp);
