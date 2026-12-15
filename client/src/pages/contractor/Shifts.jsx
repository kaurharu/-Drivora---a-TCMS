import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import WeekPicker from '../../components/WeekPicker.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { EditIcon, TrashIcon, XIcon } from '../../components/Icons.jsx';
import { addDays, mondayOf, niceDate, todayISO, weekDays } from '../../utils/dates.js';

const STATUS = { open: 'warn', allocated: 'ok', cancelled: 'off', completed: 'info' };

export default function Shifts() {
  const [params] = useSearchParams();                  // ?week=2026-12-21 opens that week
  const [monday, setMonday] = useState(mondayOf(params.get('week') || todayISO()));
  const [shifts, setShifts] = useState([]);
  const [away, setAway] = useState([]);       // who is unavailable this week
  const [drivers, setDrivers] = useState([]);
  const [trucks, setTrucks] = useState([]);
  const [openId, setOpenId] = useState(null); // which shift has the "allocate" panel open
  const [ask, setAsk] = useState(null);       // the "Are you sure?" popup (null = hidden)
  const [pick, setPick] = useState({ driverId: '', truckId: '' });
  const [copy, setCopy] = useState(null);     // the "copy this week" panel: { weeks, withDrivers }
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const sunday = addDays(monday, 6);

  // useCallback keeps the same function between renders, so useEffect doesn't loop
  const load = useCallback(() => {
    Promise.all([
      api(`/shifts?from=${monday}&to=${sunday}`),
      api(`/team/availability?from=${monday}&to=${sunday}`),
    ]).then(([s, a]) => { setShifts(s); setAway(a.filter(x => x.availability_status === 'unavailable')); setError(''); })
      .catch(err => setError(err.message));
  }, [monday, sunday]);

  useEffect(load, [load]);

  // Drivers and trucks don't change week to week: load them once
  useEffect(() => {
    api('/drivers?status=active').then(setDrivers).catch(() => {});
    api('/trucks?status=active').then(setTrucks).catch(() => {});
  }, []);

  const closeAsk = useCallback(() => setAsk(null), []);

  function changeWeek(m) {
    setMonday(m); setOpenId(null); setCopy(null); setMessage('');
  }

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
      setOpenId(null);
    } catch (err) {
      setError(err.message); // e.g. "Mia Nguyen is unavailable that day"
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

  async function removeShift(shift) {
    try {
      await api(`/shifts/${shift.shift_id}`, { method: 'DELETE' });
      setShifts(list => list.filter(s => s.shift_id !== shift.shift_id));
    } catch (err) {
      setError(err.message);
    }
  }

  async function copyWeek() {
    setError(''); setMessage('');
    try {
      const r = await api('/shifts/copy-week', { method: 'POST', body: { fromWeekStart: monday, weeks: copy.weeks, withDrivers: copy.withDrivers } });
      const parts = [`Copied ${r.created} shift${r.created === 1 ? '' : 's'}.`];
      if (copy.withDrivers) parts.push(`${r.allocated} driver${r.allocated === 1 ? '' : 's'} kept.`);
      else parts.push('Allocate drivers and trucks when you are ready.');
      if (r.skippedWeeks.length) parts.push(`Left alone (already had shifts): week of ${r.skippedWeeks.map(niceDate).join(', ')}.`);
      if (r.skipped.length) parts.push(`Not copied: ${r.skipped.map(s => `${niceDate(s.date)} (${s.reason})`).join('; ')}.`);
      setMessage(parts.join(' '));
      setCopy(null);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <div className="row">
        <h1>Shifts</h1>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link to="/contractor/shifts/plan" className="ghost quick">Plan week</Link>
          <Link to={`/contractor/shifts/new?date=${monday < todayISO() ? todayISO() : monday}`} className="btn quick">+ Add</Link>
        </div>
      </div>
      <WeekPicker monday={monday} onChange={changeWeek} />

      {copy ? (
        <div className="card" style={{ gap: 10 }}>
          <b>Copy {niceDate(monday)} – {niceDate(sunday)} forward</b>
          <label style={{ maxWidth: 320 }}>For how many weeks?
            <select value={copy.weeks} onChange={e => setCopy(c => ({ ...c, weeks: Number(e.target.value) }))}>
              {[1, 2, 3, 4, 6, 8, 12].map(n => <option key={n} value={n}>{n === 1 ? 'Next week only' : `The next ${n} weeks`}</option>)}
            </select>
          </label>
          <div className="segmented" role="radiogroup" aria-label="Copy the drivers too?" style={{ maxWidth: 420 }}>
            <button type="button" role="radio" aria-checked={copy.withDrivers} className={copy.withDrivers ? 'on' : ''} onClick={() => setCopy(c => ({ ...c, withDrivers: true }))}>With drivers</button>
            <button type="button" role="radio" aria-checked={!copy.withDrivers} className={!copy.withDrivers ? 'on' : ''} onClick={() => setCopy(c => ({ ...c, withDrivers: false }))}>Without drivers</button>
          </div>
          <p className="muted" style={{ fontSize: 13 }}>
            {copy.withDrivers
              ? 'The same drivers and trucks are kept. Anyone who is off or busy on a new day is left out, and we tell you who.'
              : 'Only the shifts are copied. You choose drivers and trucks later.'}
            {' '}Weeks that already have shifts are left alone.
          </p>
          <div className="row" style={{ justifyContent: 'flex-start' }}>
            <button className="btn" onClick={copyWeek} disabled={shifts.length === 0}>Copy</button>
            <button className="ghost" onClick={() => setCopy(null)}>Close</button>
          </div>
        </div>
      ) : (
        <button className="ghost" style={{ alignSelf: 'flex-start' }} onClick={() => { setMessage(''); setCopy({ weeks: 1, withDrivers: true }); }}>Copy this week forward</button>
      )}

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
                <p className="muted">Off: {dayAway.map(a => a.full_name + (a.notes ? ` (${a.notes})` : '')).join(', ')}</p>
              )}
              {dayShifts.length === 0 && <p className="muted">No shifts</p>}

              {dayShifts.map(s => (
                <div key={s.shift_id} className={`shift ${s.shift_status === 'cancelled' ? 'cancelled' : ''}`}>
                  <div className="shift-head">
                    <b>{s.start_time} · {s.site_name}</b>
                    <span className="icon-row">
                      <span className={`chip ${STATUS[s.shift_status]}`}>{s.shift_status}</span>
                      {s.shift_status !== 'cancelled' && (
                        <Link to={`/contractor/shifts/${s.shift_id}/edit`} className="icon-btn-sm" title="Edit shift" aria-label={`Edit shift ${niceDate(day)} ${s.start_time}`}><EditIcon /></Link>
                      )}
                      {s.shift_status !== 'cancelled' && (
                        <button className="icon-btn-sm red" title="Cancel shift" aria-label={`Cancel shift ${niceDate(day)} ${s.start_time}`}
                          onClick={() => setAsk({
                            title: 'Cancel this shift?',
                            message: `${niceDate(day)} at ${s.start_time}, ${s.site_name}. It stays on the list as "cancelled" and drivers stop seeing it.`,
                            confirmLabel: 'Yes, cancel it', onConfirm: () => cancelShift(s),
                          })}><XIcon /></button>
                      )}
                      <button className="icon-btn-sm red" title="Delete shift" aria-label={`Delete shift ${niceDate(day)} ${s.start_time}`}
                        onClick={() => setAsk({
                          title: 'Delete this shift?',
                          message: `${niceDate(day)} at ${s.start_time}, ${s.site_name}. It is removed for good, with its drivers.`,
                          confirmLabel: 'Yes, delete it', onConfirm: () => removeShift(s),
                        })}><TrashIcon /></button>
                    </span>
                  </div>
                  <p className="muted">
                    {s.drivers.length}/{s.required_drivers} driver{s.required_drivers > 1 ? 's' : ''}
                    {s.vehicle_type ? ` · ${s.vehicle_type}` : ''}{s.shift_description ? ` · ${s.shift_description}` : ''}
                  </p>
                  {s.drivers.map(d => (
                    <div key={d.assignmentId} className="row">
                      <span>{d.driverName}{d.truckRego ? ` · ${d.truckRego}` : ''}</span>
                      {s.shift_status !== 'cancelled' && (
                        <button className="icon-btn-sm red" title={`Take ${d.driverName} off this shift`} aria-label={`Take ${d.driverName} off this shift`}
                          onClick={() => setAsk({
                            title: `Take ${d.driverName} off this shift?`,
                            message: `${niceDate(day)} at ${s.start_time}, ${s.site_name}.`,
                            confirmLabel: 'Yes, take off', onConfirm: () => unallocate(s, d.assignmentId),
                          })}><XIcon /></button>
                      )}
                    </div>
                  ))}

                  {openId === s.shift_id ? (
                    <div className="allocate">
                      <select aria-label="Driver" value={pick.driverId} onChange={e => setPick(p => ({ ...p, driverId: e.target.value }))}>
                        <option value="">Choose driver…</option>
                        {drivers.map(d => {
                          const isOff = dayAway.some(a => a.driver_id === d.driver_id);
                          return <option key={d.driver_id} value={d.driver_id}>{d.full_name}{d.is_owner_driver ? ' (me)' : ''}{isOff ? ' · off' : ''}</option>;
                        })}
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
                  ) : s.shift_status !== 'cancelled' && s.drivers.length < s.required_drivers ? (
                    <button className="ghost" style={{ alignSelf: 'flex-start' }} onClick={() => { setOpenId(s.shift_id); setPick({ driverId: '', truckId: '' }); }}>Allocate driver</button>
                  ) : null}
                </div>
              ))}
            </section>
          );
        })}
      </div>

      <ConfirmDialog ask={ask} onClose={closeAsk} />
    </>
  );
}
