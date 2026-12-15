import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { addDays, fromISO, mondayOf, niceDate, todayISO, weekDays } from '../../utils/dates.js';

const TYPES = ['', 'Rigid', 'Semi', 'B-double', 'Van', 'Ute'];
const dayName = (iso) => fromISO(iso).toLocaleDateString('en-AU', { weekday: 'short' });

// Plan a week at one site: tick the days, set a start time and (optionally) a driver and truck
export default function PlanWeek() {
  const [monday, setMonday] = useState(addDays(mondayOf(todayISO()), 7)); // next week
  const [sites, setSites] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [trucks, setTrucks] = useState([]);
  const [off, setOff] = useState({});     // "2026-12-21:5" -> true when driver 5 is off that day
  const [siteId, setSiteId] = useState('');
  const [vehicleType, setVehicleType] = useState('Rigid');
  const [notes, setNotes] = useState('');
  const [repeatWeeks, setRepeatWeeks] = useState(1);
  const [rows, setRows] = useState(() => Array.from({ length: 7 }, (_, i) => ({ on: i < 5, startTime: '06:00', driverId: '', truckId: '' })));
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api('/sites?status=active').then(list => { setSites(list); if (list[0]) setSiteId(String(list[0].site_id)); }).catch(err => setError(err.message));
    api('/drivers?status=active').then(setDrivers).catch(() => {});
    api('/trucks?status=active').then(setTrucks).catch(() => {});
  }, []);

  useEffect(() => {
    api(`/team/availability?from=${monday}&to=${addDays(monday, 6)}`).then(list => {
      const map = {};
      list.filter(a => a.availability_status === 'unavailable').forEach(a => { map[`${a.available_date}:${a.driver_id}`] = true; });
      setOff(map);
    }).catch(() => {});
  }, [monday]);

  const setRow = (i, changes) => setRows(list => list.map((r, j) => j === i ? { ...r, ...changes } : r));
  const days = weekDays(monday);
  const chosen = rows.map((r, i) => ({ ...r, date: days[i] })).filter(r => r.on);
  const total = chosen.length * repeatWeeks;

  async function handleSubmit(e) {
    e.preventDefault();
    if (chosen.length === 0) return setError('Tick at least one day');
    setError(''); setResult(null); setSaving(true);
    try {
      const body = {
        siteId: Number(siteId), vehicleType, shiftDescription: notes, repeatWeeks,
        days: chosen.map(r => ({
          date: r.date, startTime: r.startTime,
          ...(r.driverId ? { driverId: Number(r.driverId) } : {}),
          ...(r.driverId && r.truckId ? { truckId: Number(r.truckId) } : {}),
        })),
      };
      setResult(await api('/shifts/plan', { method: 'POST', body }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (sites === null) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  if (sites.length === 0) return <div className="card"><h1>Plan a week</h1><p className="muted">You need a site first.</p><Link to="/contractor/sites" className="btn quick" style={{ alignSelf: 'flex-start' }}>+ Add a site</Link></div>;

  if (result) {
    return (
      <div className="card" style={{ maxWidth: 640, gap: 10 }}>
        <h1>Week planned ✓</h1>
        <p>Created <b>{result.created}</b> shift{result.created === 1 ? '' : 's'}, and put drivers on <b>{result.allocated}</b>.</p>
        {result.skipped.length > 0 && (
          <div className="chip warn" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10, display: 'block' }}>
            These still need a driver:
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              {result.skipped.map((s, i) => <li key={i}>{niceDate(s.date)}: {s.reason}</li>)}
            </ul>
          </div>
        )}
        <div className="row" style={{ justifyContent: 'flex-start' }}>
          <Link className="btn quick" to={`/contractor/shifts?week=${monday}`}>See the shifts</Link>
          <button className="ghost" onClick={() => setResult(null)}>Plan another</button>
        </div>
      </div>
    );
  }

  return (
    <form className="card" onSubmit={handleSubmit} style={{ maxWidth: 760, gap: 12 }}>
      <div className="row">
        <h1>Plan a week</h1>
        <Link to="/contractor/shifts" className="ghost quick">Cancel</Link>
      </div>

      <div className="two-col">
        <label>Site *
          <select value={siteId} onChange={e => setSiteId(e.target.value)} required>
            {sites.map(s => <option key={s.site_id} value={s.site_id}>{s.site_name}</option>)}
          </select>
        </label>
        <label>Week of (any day in the week)
          <input type="date" value={monday} onChange={e => e.target.value && setMonday(mondayOf(e.target.value))} />
        </label>
        <label>Vehicle type
          <select value={vehicleType} onChange={e => setVehicleType(e.target.value)}>
            {TYPES.map(t => <option key={t} value={t}>{t || 'Any'}</option>)}
          </select>
        </label>
        <label>Notes for drivers<input value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. Dock 4, ask for Sam" /></label>
      </div>

      <div className="plan-rows">
        {rows.map((r, i) => {
          const date = days[i];
          return (
            <div key={date} className={`plan-row ${r.on ? '' : 'off'}`}>
              <label className="plan-day">
                <input type="checkbox" checked={r.on} onChange={e => setRow(i, { on: e.target.checked })} />
                <span><b>{dayName(date)}</b> <span className="muted">{fromISO(date).getDate()}</span></span>
              </label>
              <input type="time" aria-label={`Start time ${niceDate(date)}`} value={r.startTime} disabled={!r.on} onChange={e => setRow(i, { startTime: e.target.value })} />
              <select aria-label={`Driver ${niceDate(date)}`} value={r.driverId} disabled={!r.on} onChange={e => setRow(i, { driverId: e.target.value })}>
                <option value="">Choose driver later</option>
                {drivers.map(d => (
                  <option key={d.driver_id} value={d.driver_id}>
                    {d.full_name}{d.is_owner_driver ? ' (me)' : ''}{off[`${date}:${d.driver_id}`] ? ' · off' : ''}
                  </option>
                ))}
              </select>
              <select aria-label={`Truck ${niceDate(date)}`} value={r.truckId} disabled={!r.on || !r.driverId} onChange={e => setRow(i, { truckId: e.target.value })}>
                <option value="">No truck</option>
                {trucks.map(t => <option key={t.truck_id} value={t.truck_id}>{t.registration_number}</option>)}
              </select>
            </div>
          );
        })}
      </div>

      <label style={{ maxWidth: 320 }}>Repeat
        <select value={repeatWeeks} onChange={e => setRepeatWeeks(Number(e.target.value))}>
          <option value={1}>Just this week</option>
          <option value={2}>Every week for 2 weeks</option>
          <option value={4}>Every week for 4 weeks</option>
          <option value={8}>Every week for 8 weeks</option>
          <option value={12}>Every week for 12 weeks</option>
        </select>
      </label>

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={saving || total === 0}>{saving ? 'Saving…' : `Create ${total} shift${total === 1 ? '' : 's'}`}</button>
    </form>
  );
}
