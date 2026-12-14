import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import WeekPicker from '../../components/WeekPicker.jsx';
import { addDays, mondayOf, niceDate, todayISO, weekDays } from '../../utils/dates.js';

const STATUS = { open: 'warn', allocated: 'ok', cancelled: 'off', completed: 'info' };

export default function Shifts() {
  const [monday, setMonday] = useState(mondayOf(todayISO()));
  const [shifts, setShifts] = useState([]);
  const [away, setAway] = useState([]);       // who is unavailable this week
  const [drivers, setDrivers] = useState([]);
  const [trucks, setTrucks] = useState([]);
  const [openId, setOpenId] = useState(null); // which shift has the "allocate" panel open
  const [pick, setPick] = useState({ driverId: '', truckId: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const sunday = addDays(monday, 6);

  // useCallback keeps the same function between renders, so useEffect doesn't loop
  const load = useCallback(() => {
    setError('');
    Promise.all([
      api(`/shifts?from=${monday}&to=${sunday}`),
      api(`/team/availability?from=${monday}&to=${sunday}`),
    ]).then(([s, a]) => { setShifts(s); setAway(a.filter(x => x.availability_status === 'unavailable')); })
      .catch(err => setError(err.message));
  }, [monday, sunday]);

  useEffect(load, [load]);

  // Drivers and trucks don't change week to week: load them once
  useEffect(() => {
    api('/drivers?status=active').then(setDrivers).catch(() => {});
    api('/trucks?status=active').then(setTrucks).catch(() => {});
  }, []);

  function replaceShift(updated) {
    setShifts(list => list.map(s => s.shift_id === updated.shift_id ? updated : s));
  }

  async function allocate(shift) {
    if (!pick.driverId) return;
    setError('');
    try {
      const body = { driverId: Number(pick.driverId), truckId: pick.truckId ? Number(pick.truckId) : undefined };
      replaceShift(await api(`/shifts/${shift.shift_id}/assignments`, { method: 'POST', body }));
      setPick({ driverId: '', truckId: '' });
    } catch (err) {
      setError(err.message); // e.g. "This driver is unavailable on that day"
    }
  }

  async function unallocate(shift, assignmentId) {
    try {
      replaceShift(await api(`/shifts/${shift.shift_id}/assignments/${assignmentId}`, { method: 'DELETE' }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function cancelShift(shift) {
    try {
      const r = await api(`/shifts/${shift.shift_id}/cancel`, { method: 'PATCH' });
      replaceShift({ ...shift, shift_status: r.shift_status });
    } catch (err) {
      setError(err.message);
    }
  }

  async function copyWeek() {
    setError(''); setMessage('');
    try {
      const r = await api('/shifts/copy-week', { method: 'POST', body: { fromWeekStart: monday, toWeekStart: addDays(monday, 7) } });
      setMessage(`Copied ${r.created} shifts to next week. Drivers need to be allocated again.`);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <div className="row">
        <h1>Shifts</h1>
        <Link to={`/contractor/shifts/new?date=${monday}`} className="btn" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>+ New shift</Link>
      </div>
      <WeekPicker monday={monday} onChange={(m) => { setMonday(m); setOpenId(null); }} />
      <button className="ghost" style={{ alignSelf: 'flex-start' }} onClick={copyWeek}>Copy this week to next week</button>

      {message && <p className="chip ok" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }} role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      <div className="week">
        {weekDays(monday).map(day => {
          const dayShifts = shifts.filter(s => s.shift_date === day);
          const dayAway = away.filter(a => a.available_date === day);
          return (
            <section key={day} className="card day">
              <div className="row">
                <h2>{niceDate(day)}</h2>
                {day === todayISO() && <span className="chip info">Today</span>}
              </div>
              {dayAway.length > 0 && (
                <p className="muted">Away: {dayAway.map(a => a.full_name + (a.notes ? ` (${a.notes})` : '')).join(', ')}</p>
              )}
              {dayShifts.length === 0 && <p className="muted">No shifts</p>}

              {dayShifts.map(s => (
                <div key={s.shift_id} className="shift">
                  <div className="row">
                    <b>{s.start_time} · {s.site_name}</b>
                    <span className={`chip ${STATUS[s.shift_status]}`}>{s.shift_status}</span>
                  </div>
                  <p className="muted">
                    {s.drivers.length}/{s.required_drivers} driver{s.required_drivers > 1 ? 's' : ''}
                    {s.vehicle_type ? ` · ${s.vehicle_type}` : ''}{s.shift_description ? ` · ${s.shift_description}` : ''}
                  </p>
                  {s.drivers.map(d => (
                    <div key={d.assignmentId} className="row">
                      <span>{d.driverName}{d.truckRego ? ` · ${d.truckRego}` : ''}</span>
                      {s.shift_status !== 'cancelled' && (
                        <button className="ghost" style={{ minHeight: 32 }} onClick={() => unallocate(s, d.assignmentId)}>Remove</button>
                      )}
                    </div>
                  ))}

                  {s.shift_status !== 'cancelled' && (
                    openId === s.shift_id ? (
                      <div className="allocate">
                        <select aria-label="Driver" value={pick.driverId} onChange={e => setPick(p => ({ ...p, driverId: e.target.value }))}>
                          <option value="">Choose driver…</option>
                          {drivers.map(d => <option key={d.driver_id} value={d.driver_id}>{d.full_name}{d.is_owner_driver ? ' (me)' : ''}</option>)}
                        </select>
                        <select aria-label="Truck" value={pick.truckId} onChange={e => setPick(p => ({ ...p, truckId: e.target.value }))}>
                          <option value="">No truck</option>
                          {trucks.map(t => <option key={t.truck_id} value={t.truck_id}>{t.registration_number}</option>)}
                        </select>
                        <div className="row" style={{ justifyContent: 'flex-start' }}>
                          <button className="btn" onClick={() => allocate(s)} disabled={!pick.driverId}>Allocate</button>
                          <button className="ghost" onClick={() => setOpenId(null)}>Close</button>
                        </div>
                      </div>
                    ) : (
                      <div className="row" style={{ justifyContent: 'flex-start' }}>
                        {s.drivers.length < s.required_drivers && (
                          <button className="ghost" onClick={() => { setOpenId(s.shift_id); setPick({ driverId: '', truckId: '' }); }}>Allocate driver</button>
                        )}
                        <button className="ghost" onClick={() => cancelShift(s)}>Cancel shift</button>
                      </div>
                    )
                  )}
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
