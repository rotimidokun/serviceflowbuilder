import type { ServiceFlow } from '../types';
import { formatTime, parseDuration, parseTime } from '../lib/time';

interface PreviewPanelProps {
  /** Hides the panel on mobile when the Builder tab is active. */
  hidden?: boolean;
  flow: ServiceFlow;
  /** Unapplied AI proposal. When present it is what gets rendered. */
  proposal?: ServiceFlow | null;
  onApply?: () => void;
  onDiscard?: () => void;
}

/**
 * The printable document preview.
 *
 * Reproduces the original `updatePreview()` behaviour: each row shows the
 * running start time, the duration, the owner, and the activity. Times
 * accumulate by each item's duration starting from the service start time.
 *
 * While an AI proposal is pending it renders instead of the saved flow, so
 * the user reviews the real document before committing to it.
 */
export function PreviewPanel({
  hidden = false,
  flow,
  proposal = null,
  onApply,
  onDiscard,
}: PreviewPanelProps) {
  const display = proposal ?? flow;
  let currentMinutes = parseTime(display.startTime);

  const rows = display.items.map((item, index) => {
    const startTimeStr = formatTime(currentMinutes);
    currentMinutes += parseDuration(item.duration);

    return (
      <tr key={`${index}-${item.activity}`}>
        <td className="time-cell">
          <strong>{startTimeStr}</strong>
          {item.duration ? ` (${item.duration})` : ''}
          {item.owner ? (
            <>
              <br />
              {item.owner}
            </>
          ) : null}
        </td>
        <td className="activity-cell">{item.activity}</td>
      </tr>
    );
  });

  return (
    <main className={`preview-panel${hidden ? ' mobile-hidden' : ''}`}>
      {proposal && (
        <div className="proposal-banner no-print" role="status">
          <span className="proposal-banner-text">
            ✨ AI proposal — not saved yet
          </span>
          <div className="proposal-banner-actions">
            <button type="button" className="btn" onClick={onDiscard}>
              Discard
            </button>
            <button type="button" className="btn primary" onClick={onApply}>
              Apply
            </button>
          </div>
        </div>
      )}

      <div id="flow-document" className="document-page">
        <h2 id="preview-title" className="document-title">
          <div className="preview-date">{display.date || ''}</div>
          <div className="preview-main-title">{display.title || ''}</div>
        </h2>

        <table id="preview-table">
          <tbody id="preview-body">{rows}</tbody>
        </table>
      </div>
    </main>
  );
}
