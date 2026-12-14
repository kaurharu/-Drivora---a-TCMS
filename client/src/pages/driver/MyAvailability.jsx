import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import WeekPicker from '../../components/WeekPicker.jsx';
import { addDays, mondayOf, niceDate, todayISO, weekDays } from '../../utils/dates.js';

const CHOICES = [
  { value: 'available', label: 'Available' },
  { value: 'unavailable', label: 'Away' },
  { value: null, label: 'Not set' },
];

export default function MyAvailability() {
  // Start from next week: that's usually what drivers plan
  const [monday, setMonday] = useState(addDays(mondayOf(todayISO()), 7));
  const [days, setDays] = useState({});     // { "2026-12-21": { status, notes } }
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setMessage('');
    api(`/me/availability?from=${monday}&to=${addDays(monday, 6)}`)
      .then(rows => {
        const byDay = {};
        for (const r of rows) byDay[r.available_date] = { status: r.availability_status, notes: r.notes ?? '' };
        setDays(byDay);
      })
      .catch(err => setError(err.message));
  }, [monday]);

  const set = (day, changes) => setDays(all => ({ ...all, [day]: { status: null, notes: '', ...all[day], ...changes } }));

  async function save() {
    setError(''); setMessage('');
    const body = {
      days: weekDays(monday).map(date => ({ date, status: days[date]?.status ?? null, notes: days[date]?.notes ?? '' })),
    };
    try {
      const r = await api('/me/availability', { method: 'PUT', body });
      setMessage(r.blocked.length
        ? `${r.message} (${r.blocked.map(niceDate).join(', ')})`
        : 'Saved. Your contractor can see this when planning shifts.');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <h1>My availability</h1>
      <p className="muted">Tell your contractor which days you can't work. They can't put you on a shift on a day marked Away.</p>
      <WeekPicker monday={monday} onChange={setMonday} />

      {weekDays(monday).map(day => {
        const d = days[day] ?? { status: null, notes: '' };
        const past = day < todayISO();
        return (
          <div key={day} className="card">
            <h2>{niceDate(day)}</h2>
            <div className="segmented" role="radiogroup" aria-label={`Availability for ${niceDate(day)}`}>
              {CHOICES.map(c => (
                <button key={String(c.value)} type="button" role="radio" disabled={past}
                  aria-checked={d.status === c.value} className={d.status === c.value ? 'on' : ''}
                  onClick={() => set(day, { status: c.value })}>{c.label}</button>
              ))}
            </div>
            {d.status === 'unavailable' && (
              <label>Note (optional)<input value={d.notes} maxLength={200} onChange={e => set(day, { notes: e.target.value })} placeholder="e.g. Dentist" /></label>
            )}
          </div>
        );
      })}

      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="chip info" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }} role="status">{message}</p>}
      <button className="btn" onClick={save}>Save this week</button>
    </>
  );
}
