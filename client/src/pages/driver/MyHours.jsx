import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api.js';
import WeekPicker from '../../components/WeekPicker.jsx';
import { addDays, hoursText, mondayOf, niceDate, todayISO, weekDays } from '../../utils/dates.js';

// Same rule as the server: finish earlier than start means it went past midnight
function minutesBetween(start, end) {
  if (!start || !end) return null;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  let mins = (eh * 60 + em) - (sh * 60 + sm);
  if (mins < 0) mins += 24 * 60;
  return mins;
}

export default function MyHours() {
  const today = todayISO();
  const [monday, setMonday] = useState(mondayOf(today));
  const [entries, setEntries] = useState({});   // { "2026-12-14": { start, end, id, edited } }
  const [error, setError] = useState('');
  const [savedDay, setSavedDay] = useState('');

  const load = useCallback(() => {
    api(`/time-entries?from=${monday}&to=${addDays(monday, 6)}`)
      .then(r => {
        const byDay = {};
        for (const e of r.entries) {
          byDay[e.work_date] = { id: e.time_entry_id, start: e.start_time ?? '', end: e.end_time ?? '', edited: e.is_edited };
        }
        setEntries(byDay);
      })
      .catch(err => setError(err.message));
  }, [monday]);

  useEffect(load, [load]);

  // Typing in a box only changes the screen (and the live total) until you press Save
  function edit(day, field, value) {
    setSavedDay('');
    setEntries(all => ({ ...all, [day]: { ...(all[day] ?? { start: '', end: '' }), [field]: value } }));
  }

  async function saveDay(day) {
    const e = entries[day];
    if (!e?.start) return setError('Enter a start time first');
    setError('');
    try {
      await api(`/time-entries/${day}`, { method: 'PUT', body: { startTime: e.start, endTime: e.end || null } });
      setSavedDay(day);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function start() {
    setError('');
    try { await api('/time-entries/start', { method: 'POST' }); load(); } catch (err) { setError(err.message); }
  }

  async function finish() {
    setError('');
    try { await api(`/time-entries/${entries[today].id}/finish`, { method: 'POST' }); load(); } catch (err) { setError(err.message); }
  }

  const todayEntry = entries[today];
  const thisWeek = monday === mondayOf(today);
  const total = Object.values(entries).reduce((sum, e) => sum + (minutesBetween(e.start, e.end) ?? 0), 0);

  return (
    <>
      <h1>My hours</h1>

      {thisWeek && (
        <div className="card" style={{ borderColor: 'var(--blue)' }}>
          <h2>Today · {niceDate(today)}</h2>
          {!todayEntry?.id && <button className="btn big-btn" onClick={start}>Start my day</button>}
          {todayEntry?.id && !todayEntry.end && (
            <>
              <p>Started at <b>{todayEntry.start}</b></p>
              <button className="btn big-btn" onClick={finish}>Finish my day</button>
            </>
          )}
          {todayEntry?.id && todayEntry.end && (
            <p>Done: {todayEntry.start} – {todayEntry.end} · <b>{hoursText(minutesBetween(todayEntry.start, todayEntry.end))}</b></p>
          )}
        </div>
      )}

      <WeekPicker monday={monday} onChange={setMonday} />
      {error && <p className="error" role="alert">{error}</p>}

      <div className="card">
        {weekDays(monday).map(day => {
          const e = entries[day] ?? { start: '', end: '' };
          const future = day > today;
          const mins = minutesBetween(e.start, e.end);
          return (
            <div key={day} className="hours-row">
              <b>{niceDate(day)}{e.edited && <span className="chip warn" style={{ marginLeft: 6 }}>Edited</span>}</b>
              <label>Start<input type="time" disabled={future} value={e.start} onChange={ev => edit(day, 'start', ev.target.value)} /></label>
              <label>Finish<input type="time" disabled={future} value={e.end} onChange={ev => edit(day, 'end', ev.target.value)} /></label>
              <span className="hours-total">{mins != null ? hoursText(mins) : '—'}</span>
              {!future && (
                <button className="ghost" onClick={() => saveDay(day)}>{savedDay === day ? 'Saved ✓' : 'Save'}</button>
              )}
            </div>
          );
        })}
        <div className="row"><b>Week total</b><b style={{ fontSize: 18 }}>{hoursText(total)}</b></div>
      </div>
      <p className="muted">Finish earlier than start (for example 18:00 to 02:00) counts as past midnight.</p>
    </>
  );
}
