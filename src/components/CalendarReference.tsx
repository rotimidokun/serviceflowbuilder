import { useEffect, useState } from 'react';
import type { CalendarData, CalendarMonth } from '../types';

type Status = 'loading' | 'ready' | 'error';

/**
 * Monthly church calendar reference, fetched from `public/calendar.json`.
 * Ported from the original `fetchCalendar()` / `renderCalendar()` pair.
 */
export function CalendarReference() {
  const [month, setMonth] = useState<CalendarMonth | null>(null);
  const [status, setStatus] = useState<Status>('loading');

  useEffect(() => {
    let cancelled = false;

    fetch('calendar.json')
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return response.json() as Promise<CalendarData>;
      })
      .then((data) => {
        if (cancelled) return;
        setMonth(data.months[0] ?? null);
        setStatus('ready');
      })
      .catch((error) => {
        console.error('Error loading calendar:', error);
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (status === 'error') {
    return <p className="error">Failed to load calendar data.</p>;
  }

  if (status === 'loading') {
    return <p className="empty-state">Loading calendar…</p>;
  }

  if (!month) {
    return <p className="empty-state">No calendar data available.</p>;
  }

  return (
    <div className="calendar-preview">
      <h4>{month.name}</h4>
      <div className="theme-box">
        <span className="theme-label">Theme / Text</span>
        <strong>{month.theme}</strong>
        <br />
        <span style={{ fontSize: '0.75rem' }}>{month.text}</span>
      </div>

      <div className="topic-list">
        {month.sundays.map((s) => (
          <div className="topic-row" key={`sun-${s.date}`}>
            <span className="topic-date">{s.date}</span>
            <span className="topic-name">{s.topic}</span>
          </div>
        ))}

        <hr style={{ margin: '0.5rem 0', border: 'none', borderTop: '1px dashed var(--border)' }} />

        {month.wednesdays.map((w) => (
          <div className="topic-row" key={`wed-${w.date}`}>
            <span className="topic-date">{w.date}</span>
            <span className="topic-name">{w.topic}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
