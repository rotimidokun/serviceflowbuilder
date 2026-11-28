import type { ServiceFlow } from '../types';
import { formatTime, parseDuration, parseTime } from '../lib/time';

interface PreviewPanelProps {
  /** Hides the panel on mobile when the Builder tab is active. */
  hidden?: boolean;
  flow: ServiceFlow;
}

/**
 * The printable document preview.
 *
 * Reproduces the original `updatePreview()` behaviour: each row shows the
 * running start time, the duration, the owner, and the activity. Times
 * accumulate by each item's duration starting from the service start time.
 */
export function PreviewPanel({ hidden = false, flow }: PreviewPanelProps) {
  let currentMinutes = parseTime(flow.startTime);

  const rows = flow.items.map((item, index) => {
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
      <div id="flow-document" className="document-page">
        <h2 id="preview-title" className="document-title">
          <div className="preview-date">{flow.date || ''}</div>
          <div className="preview-main-title">{flow.title || ''}</div>
        </h2>

        <table id="preview-table">
          <tbody id="preview-body">{rows}</tbody>
        </table>
      </div>
    </main>
  );
}
