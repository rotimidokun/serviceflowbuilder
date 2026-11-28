import type { ExportHistory } from '../types';

interface ExportHistoryProps {
  history: ExportHistory;
  onLoad: (title: string) => void;
}

/**
 * Previously exported services, saved in localStorage.
 * Clicking one loads it back into the editor after confirmation.
 */
export function ExportHistoryList({ history, onLoad }: ExportHistoryProps) {
  const titles = Object.keys(history);

  if (titles.length === 0) {
    return <p className="empty-state">No exported services yet.</p>;
  }

  return (
    <div className="history-list">
      {titles.map((title) => {
        const item = history[title];
        return (
          <div
            className="history-item"
            key={title}
            role="button"
            tabIndex={0}
            onClick={() => onLoad(title)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onLoad(title);
              }
            }}
          >
            <div className="history-date">{item.date || 'No Date'}</div>
            <div className="history-title">{title}</div>
          </div>
        );
      })}
    </div>
  );
}
