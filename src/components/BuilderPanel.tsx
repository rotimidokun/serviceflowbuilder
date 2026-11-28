import type { ReactNode } from 'react';
import type { ExportHistory, FlowItem, ServiceFlow, SidebarMode } from '../types';
import { templates } from '../data/templates';
import { ItemCard } from './ItemCard';
import { CalendarReference } from './CalendarReference';
import { ExportHistoryList } from './ExportHistory';

interface BuilderPanelProps {
  /** Hides the panel on mobile when the Preview tab is active. */
  hidden?: boolean;
  /** Hand-editing form vs the AI chat. */
  mode: SidebarMode;
  onModeChange: (mode: SidebarMode) => void;
  /** Rendered in the scroll area while in AI mode. */
  aiPanel: ReactNode;
  flow: ServiceFlow;
  history: ExportHistory;
  onPatch: (patch: Partial<ServiceFlow>) => void;
  onTemplateChange: (templateKey: string) => void;
  onItemChange: (index: number, field: keyof FlowItem, value: string) => void;
  onMoveItem: (index: number, direction: -1 | 1) => void;
  onRemoveItem: (index: number) => void;
  onAddItem: () => void;
  onExport: () => void;
  onLoadHistory: (title: string) => void;
}

/**
 * The left-hand builder sidebar: general info, template picker,
 * service items, calendar reference, and export history.
 */
export function BuilderPanel({
  hidden = false,
  mode,
  onModeChange,
  aiPanel,
  flow,
  history,
  onPatch,
  onTemplateChange,
  onItemChange,
  onMoveItem,
  onRemoveItem,
  onAddItem,
  onExport,
  onLoadHistory,
}: BuilderPanelProps) {
  return (
    <aside className={`builder-panel no-print${hidden ? ' mobile-hidden' : ''}`}>
      <header className="panel-header">
        <h2>
          The Brooks Service <br /> Flow Builder
        </h2>
        <div className="global-actions">
          <button id="export-pdf" className="btn primary" type="button" onClick={onExport}>
            Export to PDF
          </button>
        </div>
      </header>

      <div className="mode-toggle" role="tablist" aria-label="Editing mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'builder'}
          className={mode === 'builder' ? 'active' : ''}
          onClick={() => onModeChange('builder')}
        >
          ✏️ Edit
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'ai'}
          className={mode === 'ai' ? 'active' : ''}
          onClick={() => onModeChange('ai')}
        >
          ✨ Ask AI
        </button>
      </div>

      {mode === 'ai' ? (
        <div className="scroll-area scroll-area-fixed">{aiPanel}</div>
      ) : (
      <form id="builder-form" className="scroll-area" onSubmit={(e) => e.preventDefault()}>
        <section className="form-section">
          <h3>General Info</h3>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="input-title">Service Title</label>
              <input
                id="input-title"
                type="text"
                placeholder="e.g. THANKSGIVING SERVICE"
                value={flow.title}
                onChange={(e) => onPatch({ title: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label htmlFor="input-date">Service Date</label>
              <input
                id="input-date"
                type="text"
                placeholder="e.g. 15 FEBRUARY 2026"
                value={flow.date ?? ''}
                onChange={(e) => onPatch({ date: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="select-template">Template</label>
            <select
              id="select-template"
              value={flow.templateKey ?? ''}
              onChange={(e) => onTemplateChange(e.target.value)}
            >
              {templates.map((template) => (
                <option key={template.key} value={template.key}>
                  {template.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="input-start-time">Start Time</label>
            <input
              id="input-start-time"
              type="text"
              placeholder="e.g. 9:00 am"
              value={flow.startTime}
              onChange={(e) => onPatch({ startTime: e.target.value })}
            />
            <small>Sequenced flows will start from this time.</small>
          </div>
        </section>

        <section className="form-section">
          <div className="section-header">
            <h3>Service Items</h3>
            <button id="add-item" type="button" className="btn-text" onClick={onAddItem}>
              + Add Item
            </button>
          </div>
          <div id="items-container" className="items-list">
            {flow.items.length === 0 ? (
              <p className="empty-state">No items yet. Add one to get started.</p>
            ) : (
              flow.items.map((item, index) => (
                <ItemCard
                  key={index}
                  item={item}
                  index={index}
                  isFirst={index === 0}
                  isLast={index === flow.items.length - 1}
                  onChange={(field, value) => onItemChange(index, field, value)}
                  onMoveUp={() => onMoveItem(index, -1)}
                  onMoveDown={() => onMoveItem(index, 1)}
                  onRemove={() => onRemoveItem(index)}
                />
              ))
            )}
          </div>
        </section>

        <section className="form-section no-print">
          <h3>Monthly Reference</h3>
          <div id="calendar-reference">
            <CalendarReference />
          </div>
        </section>

        <section className="form-section no-print">
          <h3>Export History</h3>
          <div id="history-container">
            <ExportHistoryList history={history} onLoad={onLoadHistory} />
          </div>
        </section>
      </form>
      )}
    </aside>
  );
}
