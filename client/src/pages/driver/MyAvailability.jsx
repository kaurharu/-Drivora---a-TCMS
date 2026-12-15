import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import WeekPicker from '../../components/WeekPicker.jsx';
import { addDays, fromISO, mondayOf, niceDate, todayISO, weekDays } from '../../utils/dates.js';

const dayName = (iso) => fromISO(iso).toLocaleDateString('en-AU', { weekday: 'long' });
const shortDate = (iso) => fromISO(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });

export default function MyAvailability() {
  // Start from next week: that's usually what drivers plan
  const [monday, setMonday] = useState(addDays(mondayOf(todayISO()), 7));
  const [days, setDays] = useState({});     // { "2026-12-21": { status, notes } }
  const [weeks, setWeeks] = useState(1);    // save for this week only, or repeat it
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/me/availability?from=${monday}&to=${addDays(monday, 6)}`)
      .then(rows => {
        const byDay = {};
        for (const r of rows) byDay[r.available_date] = { status: r.availability_status, notes: r.notes ?? '' };
        setDays(byDay);
        setMessage('');
      })
      .catch(err => setError(err.message));
  }, [monday]);

  // Tap a button to choose it. Tap the same one again to clear the day.
  function choose(day, status) {
    setMessage('');
    setDays(all => {
      const now = all[day] ?? { status: null, notes: '' };
      return { ...all, [day]: { ...now, status: now.status === status ? null : status } };
    });
  }
  const setNote = (day, notes) => setDays(all => ({ ...all, [day]: { ...all[day], notes } }));

  async function save() {
    setError(''); setMessage('');
    // The same Monday-to-Sunday pattern, copied into each week you chose
    const list = [];
    for (let w = 0; w < weeks; w++) {
      weekDays(monday).forEach((date, i) => {
        const d = days[date] ?? { status: null, notes: '' };
        const target = addDays(monday, w * 7 + i);
        if (target >= todayISO()) list.push({ date: target, status: d.status, notes: d.notes ?? '' });
      });
    }
    if (list.length === 0) return setMessage('These days are in the past, so there is nothing to save.');
    try {
      const r = await api('/me/availability', { method: 'PUT', body: { days: list } });
      setMessage(r.blocked.length
        ? `${r.message} (${r.blocked.map(niceDate).join(', ')})`
        : `Saved${weeks > 1 ? ` for ${weeks} weeks` : ''}. Your contractor can see this when planning shifts.`);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <h1>My availability</h1>
      <p className="muted">Tap <b>Available</b> or <b>Off</b> for each day. Tap it again to clear it. Your contractor can't put you on a shift on a day you're Off.</p>
      <WeekPicker monday={monday} onChange={setMonday} />

      <div className="card" style={{ gap: 0, padding: '4px 16px' }}>
        {weekDays(monday).map(day => {
          const d = days[day] ?? { status: null, notes: '' };
          const past = day < todayISO();
          return (
            <div key={day} className="avail-row">
              <div>
                <b>{dayName(day)}</b>
                <span className="muted" style={{ fontSize: 13, display: 'block' }}>{shortDate(day)}{past ? ' · past' : ''}</span>
              </div>
              <div className="avail-btns" role="radiogroup" aria-label={`Availability for ${niceDate(day)}`}>
                <button type="button" role="radio" disabled={past} aria-checked={d.status === 'available'}
                  className={`avail-btn ${d.status === 'available' ? 'yes' : ''}`} onClick={() => choose(day, 'available')}>Available</button>
                <button type="button" role="radio" disabled={past} aria-checked={d.status === 'unavailable'}
                  className={`avail-btn ${d.status === 'unavailable' ? 'no' : ''}`} onClick={() => choose(day, 'unavailable')}>Off</button>
              </div>
              {d.status === 'unavailable' && !past && (
                <label className="avail-note">Reason (optional)
                  <input value={d.notes ?? ''} maxLength={200} onChange={e => setNote(day, e.target.value)} placeholder="e.g. Dentist" />
                </label>
              )}
            </div>
          );
        })}
      </div>

      <label style={{ maxWidth: 320 }}>Save for
        <select value={weeks} onChange={e => setWeeks(Number(e.target.value))}>
          <option value={1}>This week only</option>
          <option value={2}>This week and next week</option>
          <option value={4}>The next 4 weeks</option>
        </select>
      </label>

      <div className="card row" style={{ fontSize: 14 }}>
        <span className="muted">Need a longer break?</span>
        <Link to="/driver/leave" className="ghost quick">Apply for leave</Link>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="chip info" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }} role="status">{message}</p>}
      <button className="btn" onClick={save}>Save availability</button>
    </>
  );
}
