import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { mondayOf, niceDate, todayISO, weekDays } from '../../utils/dates.js';

const TYPES = ['', 'Rigid', 'Semi', 'B-double', 'Van', 'Ute'];

export default function NewShift() {
  const navigate = useNavigate();
  const [params] = useSearchParams();               // reads ?date=... from the address bar
  const startDate = params.get('date') || todayISO();

  const [sites, setSites] = useState([]);
  const [form, setForm] = useState({ siteId: '', startTime: '06:00', vehicleType: 'Rigid', requiredDrivers: 1, shiftDescription: '' });
  const [days, setDays] = useState([startDate]);    // one day, or several to repeat
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/sites?status=active').then(list => {
      setSites(list);
      if (list[0]) setForm(f => ({ ...f, siteId: String(list[0].site_id) }));
    }).catch(err => setError(err.message));
  }, []);

  const update = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  const toggleDay = (d) => setDays(list => list.includes(d) ? list.filter(x => x !== d) : [...list, d].sort());

  async function handleSubmit(e) {
    e.preventDefault();
    if (days.length === 0) return setError('Pick at least one day');
    setError(''); setBusy(true);
    const base = { ...form, siteId: Number(form.siteId), requiredDrivers: Number(form.requiredDrivers) };
    try {
      if (days.length === 1) {
        await api('/shifts', { method: 'POST', body: { ...base, shiftDate: days[0] } });
      } else {
        await api('/shifts/repeat', { method: 'POST', body: { ...base, dates: days } });
      }
      navigate('/contractor/shifts');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (sites.length === 0 && !error) {
    return (
      <div className="card" style={{ maxWidth: 560 }}>
        <h1>New shift</h1>
        <p className="muted">You need a site first. <Link to="/contractor/sites">Add a site</Link></p>
      </div>
    );
  }

  return (
    <form className="card" onSubmit={handleSubmit} style={{ maxWidth: 560, gap: 12 }}>
      <div className="row">
        <h1>New shift</h1>
        <Link to="/contractor/shifts">Cancel</Link>
      </div>

      <label>Site *
        <select name="siteId" required value={form.siteId} onChange={update}>
          {sites.map(s => <option key={s.site_id} value={s.site_id}>{s.site_name}</option>)}
        </select>
      </label>
      <p className="muted">New site? <Link to="/contractor/sites">Add it on the Sites page</Link></p>

      <div className="two-col">
        <label>Start time *<input type="time" name="startTime" required value={form.startTime} onChange={update} /></label>
        <label>Drivers needed<input type="number" name="requiredDrivers" min="1" max="20" value={form.requiredDrivers} onChange={update} /></label>
      </div>
      <p className="muted">No finish time: drivers record when they actually finish.</p>

      <label>Vehicle type
        <select name="vehicleType" value={form.vehicleType} onChange={update}>
          {TYPES.map(t => <option key={t} value={t}>{t || 'Any'}</option>)}
        </select>
      </label>
      <label>Notes for the driver<input name="shiftDescription" value={form.shiftDescription} onChange={update} placeholder="e.g. Dock 4, ask for Sam" /></label>

      <fieldset style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10 }}>
        <legend style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>Days (tick more than one to repeat)</legend>
        <div className="days">
          {weekDays(mondayOf(startDate)).map(d => (
            <label key={d} className={`day-pick ${days.includes(d) ? 'on' : ''}`}>
              <input type="checkbox" checked={days.includes(d)} onChange={() => toggleDay(d)} />
              {niceDate(d)}
            </label>
          ))}
        </div>
      </fieldset>

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Saving…' : days.length > 1 ? `Save ${days.length} shifts` : 'Save shift'}</button>
    </form>
  );
}
