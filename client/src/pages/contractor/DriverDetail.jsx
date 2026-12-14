import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import WeekPicker from '../../components/WeekPicker.jsx';
import { addDays, hoursText, mondayOf, niceDate, todayISO } from '../../utils/dates.js';

export default function DriverDetail() {
  const { id } = useParams(); // the :id from the address bar
  const [driver, setDriver] = useState(null);
  const [monday, setMonday] = useState(mondayOf(todayISO()));
  const [hours, setHours] = useState({ entries: [], totalMinutes: 0 });
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/drivers/${id}`).then(setDriver).catch(err => setError(err.message));
  }, [id]);

  useEffect(() => {
    api(`/team/drivers/${id}/hours?from=${monday}&to=${addDays(monday, 6)}`)
      .then(setHours)
      .catch(err => setError(err.message));
  }, [id, monday]);

  async function toggleStatus() {
    const status = driver.driver_status === 'active' ? 'inactive' : 'active';
    try {
      await api(`/drivers/${id}/status`, { method: 'PATCH', body: { status } });
      setDriver(d => ({ ...d, driver_status: status }));
    } catch (err) {
      setError(err.message);
    }
  }

  if (error && !driver) return <p className="error">{error}</p>;
  if (!driver) return <p className="muted">Loading…</p>;

  return (
    <>
      <Link to="/contractor/drivers">‹ Drivers</Link>
      <div className="card">
        <div className="row">
          <h1>{driver.full_name}</h1>
          <span className={`chip ${driver.driver_status === 'active' ? 'ok' : 'off'}`}>{driver.driver_status === 'active' ? 'Active' : 'Inactive'}</span>
        </div>
        <p className="muted">{driver.email}{driver.phone ? ` · ${driver.phone}` : ''}</p>
        <p className="muted">Started {driver.joining_date ? niceDate(driver.joining_date) : '—'} · Usual truck {driver.regular_truck_rego ?? 'none'}</p>
        <p className="muted">
          Licence: {driver.licence_number ? `${driver.licence_class ?? ''} ${driver.licence_state ?? ''} · expires ${driver.licence_expiry ? niceDate(driver.licence_expiry) : '—'}` : 'not added yet'}
        </p>
        {!driver.is_owner_driver && (
          <button className="ghost" style={{ alignSelf: 'flex-start' }} onClick={toggleStatus}>
            {driver.driver_status === 'active' ? 'Deactivate driver' : 'Activate driver'}
          </button>
        )}
      </div>

      <h2>Hours</h2>
      <WeekPicker monday={monday} onChange={setMonday} />
      <div className="card">
        {hours.entries.length === 0 ? <p className="muted">No hours recorded this week.</p> : hours.entries.map(e => (
          <div key={e.time_entry_id} style={{ borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
            <div className="row">
              <b>{niceDate(e.work_date)}</b>
              <span>{e.start_time} – {e.end_time ?? 'not finished'} · <b>{hoursText(e.minutes)}</b></span>
            </div>
            {e.is_edited && (
              <p className="muted">
                <span className="chip warn">Edited</span>{' '}
                {e.changes.length > 0 && `was ${e.changes[0].oldStart ?? '—'} – ${e.changes[0].oldEnd ?? '—'}`}
              </p>
            )}
          </div>
        ))}
        <div className="row"><b>Total</b><b>{hoursText(hours.totalMinutes)}</b></div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
