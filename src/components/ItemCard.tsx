import type { FlowItem } from '../types';

interface ItemCardProps {
  item: FlowItem;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  onChange: (field: keyof FlowItem, value: string) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}

/**
 * One editable activity card in the builder sidebar.
 *
 * Mirrors the `#item-form-template` markup from the original `index.html`.
 * The per-item "Time" field is intentionally not shown — the preview
 * computes times from the service start time and durations.
 */
export function ItemCard({
  item,
  index,
  isFirst,
  isLast,
  onChange,
  onMoveUp,
  onMoveDown,
  onRemove,
}: ItemCardProps) {
  return (
    <div className="item-form-card">
      <div className="card-header">
        <div className="header-left">
          <span className="item-index">{`Item ${index + 1}`}</span>
          <div className="reorder-actions">
            <button
              type="button"
              className="move-up"
              title="Move Up"
              onClick={onMoveUp}
              disabled={isFirst}
            >
              ↑
            </button>
            <button
              type="button"
              className="move-down"
              title="Move Down"
              onClick={onMoveDown}
              disabled={isLast}
            >
              ↓
            </button>
          </div>
        </div>
        <button type="button" className="remove-item" title="Remove" onClick={onRemove}>
          ×
        </button>
      </div>

      <div className="item-fields">
        <div className="form-row">
          <div className="form-group" style={{ display: 'none' }}>
            <label>Time</label>
            <input type="text" className="field-time" placeholder="9:00 am" readOnly />
          </div>
          <div className="form-group">
            <label>Duration</label>
            <input
              type="text"
              className="field-duration"
              placeholder="25 Min"
              value={item.duration}
              onChange={(e) => onChange('duration', e.target.value)}
            />
          </div>
        </div>
        <div className="form-group">
          <label>Activity</label>
          <input
            type="text"
            className="field-activity"
            placeholder="Praise & Worship"
            value={item.activity}
            onChange={(e) => onChange('activity', e.target.value)}
          />
        </div>
        <div className="form-group">
          <label>Person / Owner (Optional)</label>
          <input
            type="text"
            className="field-owner"
            placeholder="MP"
            value={item.owner}
            onChange={(e) => onChange('owner', e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
