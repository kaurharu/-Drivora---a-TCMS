import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import WeekPicker from '../../components/WeekPicker.jsx';
import { CheckIcon } from '../../components/Icons.jsx';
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
  const [params] = useSearchParams();
  const focusDay = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date') : null; // from tapping a shift
  const [monday, setMonday] = useState(mondayOf(focusDay ?? today));
  const [entries, setEntries] = useState({});   // { "2026-12-14": { start, end, id, edited } }
  const [shiftDays, setShiftDays] = useState(new Set()); // days you have a shift (only those can have hours)
  const [changed, setChanged] = useState(new Set());     // days edited but not saved yet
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
        setShiftDays(new Set(r.shiftDays ?? []));
        setChanged(new Set());
      })
      .catch(err => setError(err.message));
  }, [monday]);

  useEffect(load, [load]);

  // Typing in a box only changes the screen (and the live total) until you press Save
  function edit(day, field, value) {
    setSavedDay('');
    setChanged(c => new Set(c).add(day));
    setEntries(all => ({ ...all, [day]: { ...(all[day] ?? { start: '', end: '' }), [field]: value } }));
  }

  async function saveDay(day) {
    const e = entries[day];
    if (!e?.start) return setError('Enter a start time first');
    // Times can't be in the future (the server checks this too)
    if (day === today) {
      const now = new Date().toTimeString().slice(0, 5);          // "19:00"
      if (e.start > now) return setError("The start time can't be later than now");
      if (e.end && (e.end > now || e.end < e.start)) return setError("The finish time can't be later than now");
    }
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
  const nowTime = new Date().toTimeString().slice(0, 5);
  const thisWeek = monday === mondayOf(today);
  const total = Object.values(entries).reduce((sum, e) => sum + (minutesBetween(e.start, e.end) ?? 0), 0);

  return (
    <>
      <h1>My hours</h1>

      {thisWeek && (
        <div className="card" style={{ borderColor: 'var(--blue)' }}>
          <h2>Today · {niceDate(today)}</h2>
          {!todayEntry?.id && (shiftDays.has(today)
            ? <button className="btn big-btn" onClick={start}>Start my day</button>
            : <p className="muted">No shift today, so there are no hours to record.</p>)}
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
          // Hours only on a shift day (or a day that already has hours, so it can be corrected)
          const canEnter = !future && (shiftDays.has(day) || Boolean(e.id));
          return (
            <div key={day} className={`hours-row${day === focusDay ? ' focus' : ''}`}>
              <b>{niceDate(day)}{e.edited && <span className="chip warn" style={{ marginLeft: 6 }}>Edited</span>}</b>
              {canEnter ? (
                <>
                  <input type="time" aria-label={`Start on ${niceDate(day)}`} max={day === today ? nowTime : undefined} value={e.start} onChange={ev => edit(day, 'start', ev.target.value)} />
                  <span className="muted" aria-hidden="true">–</span>
                  <input type="time" aria-label={`Finish on ${niceDate(day)}`} max={day === today ? nowTime : undefined} value={e.end} onChange={ev => edit(day, 'end', ev.target.value)} />
                  {savedDay === day && !changed.has(day)
                    ? <span className="saved-tick" role="status" aria-label="Saved"><CheckIcon /></span>
                    : <button className="icon-btn-sm green" title="Save this day" aria-label={`Save ${niceDate(day)}`}
                        disabled={!changed.has(day)} onClick={() => saveDay(day)}><CheckIcon /></button>}
                  <span className="hours-total">{mins != null ? hoursText(mins) : '—'}</span>
                </>
              ) : (
                <span className="muted hours-none">{future ? (shiftDays.has(day) ? 'Shift booked' : '—') : 'No shift'}</span>
              )}
            </div>
          );
        })}
        <div className="row"><b>Week total</b><b style={{ fontSize: 18 }}>{hoursText(total)}</b></div>
      </div>
      <p className="muted">You can record hours on days you have a shift, and never later than the time now. Tap the green tick to save a day. Finish earlier than start (for example 18:00 to 02:00) counts as past midnight.</p>
    </>
  );
}
