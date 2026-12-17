import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { hoursText, niceDate, todayISO } from '../utils/dates.js';

// Today's shift: Start work / Finish work in one tap. Times are taken from the clock,
// so they can never be in the future. To change a time afterwards, use My hours.
export default function WorkDayDialog({ shift, onClose }) {
  const today = todayISO();
  const [entry, setEntry] = useState(undefined); // undefined = loading, null = not started
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api(`/time-entries?from=${today}&to=${today}`)
      .then(r => setEntry(r.entries[0] ?? null))
      .catch(err => setError(err.message));
  }, [today]);
  useEffect(load, [load]);

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function act(fn) {
    setBusy(true); setError('');
    try { setEntry(await fn()); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  const start = () => act(() => api('/time-entries/start', { method: 'POST' }));
  const finish = () => act(() => api(`/time-entries/${entry.time_entry_id}/finish`, { method: 'POST' }));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card work-day" role="dialog" aria-modal="true" aria-labelledby="work-day-title" onClick={e => e.stopPropagation()}>
        <h2 id="work-day-title">Today · {niceDate(today)}</h2>
        <p><b>Start {shift.start_time}</b> · {shift.site_name}</p>

        {entry === undefined && !error && <p className="muted">Loading…</p>}
        {entry === null && (
          <button className="work-btn start" disabled={busy} onClick={start}>{busy ? 'Starting…' : 'Start work'}</button>
        )}
        {entry && !entry.end_time && (
          <>
            <p className="chip info work-status">Started at {entry.start_time}</p>
            <button className="work-btn finish" disabled={busy} onClick={finish}>{busy ? 'Finishing…' : 'Finish work'}</button>
          </>
        )}
        {entry?.end_time && (
          <p className="chip ok work-status">Done: {entry.start_time} – {entry.end_time} · {hoursText(entry.minutes)}</p>
        )}
        {error && <p className="error" role="alert">{error}</p>}

        <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
          <Link to={`/driver/hours?date=${today}`} className="ghost quick">Change times in My hours</Link>
          <button className="ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
