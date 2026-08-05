import {LitElement, html, css} from 'lit';
import {state} from 'lit/decorators.js';
import {type Event as EventType, type EventData} from '../db.js';
import {updateEvent, deleteEvent} from '../db.js';

interface EditState {
  title?: string;
  dateRange?: string;
  description?: string;
}

/**
 * Admin panel for editing/deleting events
 */
export class ContinuityAdminPanel extends LitElement {
  @state() event: EventType | null = null;
  @state() isEditing: boolean = false;
  @state() editData: EditState = {};
  @state() loading: boolean = false;
  @state() error: string = '';

  override connectedCallback(): void {
    super.connectedCallback();
  }

  private _startEdit(): void {
    if (!this.event) return;
    this.isEditing = true;
    this.editData = {
      title: this.event.title,
      dateRange: this.event.dateRange,
      description: this.event.description,
    };
  }

  private _cancelEdit(): void {
    this.isEditing = false;
    this.editData = {};
  }

  private _handleInputChange(e: Event): void {
    const target = e.target as HTMLInputElement | HTMLTextAreaElement;
    const name = target.name;
    const value = target.value;
    this.editData = {...this.editData, [name]: value};
  }

  private async _handleSave(): Promise<void> {
    if (!this.event?.id) return;

    this.loading = true;
    this.error = '';

    try {
      await updateEvent(this.event.id, this.event.section, this.editData as Partial<EventData>);
      this.isEditing = false;
      this.dispatchEvent(new CustomEvent('event-updated', {
        bubbles: true,
        composed: true,
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.error = `Error: ${message}`;
    } finally {
      this.loading = false;
    }
  }

  private async _handleDelete(): Promise<void> {
    if (!this.event?.id || !confirm('Are you sure you want to delete this event?')) return;

    this.loading = true;
    try {
      await deleteEvent(this.event.id, this.event.section);
      this.dispatchEvent(new CustomEvent('event-deleted', {
        bubbles: true,
        composed: true,
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.error = `Error: ${message}`;
    } finally {
      this.loading = false;
    }
  }

  private _renderEditMode() {
    return html`
      <div class="edit-form">
        <h3>Edit Event</h3>

        <div class="form-group">
          <label for="title">Title</label>
          <input
            id="title"
            name="title"
            type="text"
            .value=${this.editData.title || ''}
            @input=${this._handleInputChange}
          />
        </div>

        <div class="form-group">
          <label for="dateRange">Date Range</label>
          <input
            id="dateRange"
            name="dateRange"
            type="text"
            .value=${this.editData.dateRange || ''}
            @input=${this._handleInputChange}
          />
        </div>

        <div class="form-group">
          <label for="description">Description</label>
          <textarea
            id="description"
            name="description"
            rows="4"
            .value=${this.editData.description || ''}
            @input=${this._handleInputChange}
          ></textarea>
        </div>

        ${this.error ? html`<div class="error">${this.error}</div>` : ''}

        <div class="form-actions">
          <button class="btn btn-primary" @click=${this._handleSave} ?disabled=${this.loading}>
            ${this.loading ? 'Saving...' : 'Save'}
          </button>
          <button class="btn btn-secondary" @click=${this._cancelEdit}>Cancel</button>
        </div>
      </div>
    `;
  }

  private _renderViewMode() {
    if (!this.event) return html``;

    const e = this.event as unknown as { timeline?: { comics?: { title: string }[] }[] };
    const totalComics = e.timeline?.reduce((sum: number, entry) => sum + (entry.comics?.length || 0), 0) || 0;

    return html`
      <div class="admin-view">
        <div class="admin-header">
          <h3>Event Actions</h3>
        </div>

        <div class="admin-meta">
          <p><strong>ID:</strong> ${this.event.id}</p>
          <p><strong>Section:</strong> ${this.event.section}</p>
          <p><strong>Timeline entries:</strong> ${e.timeline?.length || 0}</p>
          <p><strong>Comics:</strong> ${totalComics}</p>
        </div>

        <div class="admin-actions">
          <button class="btn btn-secondary" @click=${this._startEdit}>Edit</button>
          <button class="btn btn-danger" @click=${this._handleDelete}>Delete</button>
        </div>
      </div>
    `;
  }

  override render() {
    if (!this.event) {
      return html`
        <div class="admin-panel">
          <p>Select an event to manage</p>
        </div>
      `;
    }

    return html`
      <div class="admin-panel">
        ${this.isEditing ? this._renderEditMode() : this._renderViewMode()}
      </div>
    `;
  }

  static override styles = css`
    :host {
      display: block;
      width: 100%;
      box-sizing: border-box;
    }

    .admin-panel {
      max-width: 600px;
      margin: 0 auto;
      padding: 24px;
    }

    .admin-header {
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid #30363d;
    }

    .admin-header h3 {
      font-size: 16px;
      font-weight: 600;
      color: #f0f6fc;
    }

    .admin-meta {
      margin-bottom: 16px;
    }

    .admin-meta p {
      font-size: 13px;
      color: #8b949e;
      margin: 4px 0;
    }

    .admin-actions {
      display: flex;
      gap: 8px;
    }

    .edit-form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .form-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .form-group label {
      font-size: 12px;
      font-weight: 600;
      color: #8b949e;
      text-transform: uppercase;
    }

    .form-group input,
    .form-group textarea {
      padding: 8px 12px;
      background: #0d1117;
      border: 1px solid #30363d;
      border-radius: 6px;
      color: #c9d1d9;
      font-size: 14px;
      font-family: inherit;
    }

    .form-group input:focus,
    .form-group textarea:focus {
      outline: none;
      border-color: #58a6ff;
    }

    .form-actions {
      display: flex;
      gap: 8px;
    }

    .error {
      color: #f85149;
      font-size: 13px;
    }

    .btn {
      padding: 8px 16px;
      border: 1px solid #30363d;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.15s;
    }

    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .btn-primary {
      background: #238636;
      color: white;
      border-color: #238636;
    }

    .btn-primary:hover:not(:disabled) {
      background: #2ea043;
    }

    .btn-secondary {
      background: #21262d;
      color: #c9d1d9;
    }

    .btn-secondary:hover:not(:disabled) {
      background: #30363d;
    }

    .btn-danger {
      background: #da3633;
      color: white;
      border-color: #da3633;
    }

    .btn-danger:hover:not(:disabled) {
      background: #f85149;
    }
  `;
}

customElements.define('continuity-admin-panel', ContinuityAdminPanel);
