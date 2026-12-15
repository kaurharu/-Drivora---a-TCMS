import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import Avatar from '../../components/Avatar.jsx';
import AvailabilityBoxes from '../../components/AvailabilityBoxes.jsx';
import WeekPicker from '../../components/WeekPicker.jsx';
import { addDays, hoursText, mondayOf, niceDate, todayISO } from '../../utils/dates.js';

// A label: value line, like "Phone   0411 222 333"
function KV({ k, children }) {
  return <div className="kv"><span className="muted">{k}</span><span>{children}</span></div>;
}

function Expiry({ days }) {
  if (days == null) return null;
  if (days < 0) return <span className="chip off">Expired</span>;
  if (days <= 30) return <span className="chip warn">{days} day{days === 1 ? '' : 's'} left</span>;
  return <span className="chip ok">Valid</span>;
}

export default function DriverDetail() {
  const { id } = useParams(); // the :id from the address bar
  const [driver, setDriver] = useState(null);
  const [monday, setMonday] = useState(mondayOf(todayISO()));
  const [hours, setHours] = useState({ entries: [], totalMinutes: 0 });
  const [avail, setAvail] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/drivers/${id}`).then(setDriver).catch(err => setError(err.message));
  }, [id]);

  // Hours and availability follow the week picker
  useEffect(() => {
    const to = addDays(monday, 6);
    api(`/team/drivers/${id}/hours?from=${monday}&to=${to}`).then(setHours).catch(err => setError(err.message));
    api(`/team/availability?from=${monday}&to=${to}`).then(rows => {
      const map = {};
      rows.filter(r => r.driver_id === Number(id)).forEach(r => { map[r.available_date] = r.availability_status; });
      setAvail(map);
    }).catch(() => {});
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

  const emergency = [driver.emergency_name, driver.emergency_relationship, driver.emergency_phone].filter(Boolean).join(' · ');
  const inductions = driver.inductions ?? [];

  return (
    <>
      <Link to="/contractor/drivers" className="ghost quick" style={{ alignSelf: 'flex-start' }}>‹ All drivers</Link>

      <div className="row" style={{ justifyContent: 'flex-start', gap: 14 }}>
        <Avatar photo={driver.photo} name={driver.full_name} size={72} />
        <div>
          <h1>{driver.full_name}{driver.is_owner_driver ? ' (you)' : ''}</h1>
          <span className={`chip ${driver.driver_status === 'active' ? 'ok' : 'off'}`}>{driver.driver_status === 'active' ? 'Active' : 'Inactive'}</span>
        </div>
      </div>

      <div className="detail-grid">
        <div className="card" style={{ gap: 4 }}>
          <h2>Contact</h2>
          <KV k="Phone">{driver.phone ? <a href={`tel:${driver.phone.replace(/\s/g, '')}`}>{driver.phone}</a> : 'Not added'}</KV>
          <KV k="Email">{driver.email}</KV>
          <KV k="Emergency">{emergency || 'Not added yet'}</KV>
          <KV k="Started">{driver.joining_date ? niceDate(driver.joining_date) : '—'}</KV>
          <KV k="Usual truck">{driver.regular_truck_rego ?? 'None'}</KV>
        </div>

        <div className="card" style={{ gap: 4 }}>
          <div className="row"><h2>Licence and inductions</h2><span className="chip info" title="Coming in Version 3">Licence photo: V3</span></div>
          {driver.licence_number ? (
            <>
              <KV k="Number">{driver.licence_number}{driver.licence_state ? ` · ${driver.licence_state}` : ''}</KV>
              <KV k="Class">{driver.licence_class ?? '—'}</KV>
              <KV k="Expiry">{driver.licence_expiry ? <>{niceDate(driver.licence_expiry)} <Expiry days={driver.licence_days_left} /></> : '—'}</KV>
            </>
          ) : <p className="muted">Licence not added yet. The driver adds it on their profile.</p>}
          {inductions.length === 0
            ? <KV k="Inductions">None added yet</KV>
            : inductions.map(i => (
              <KV key={i.inductionId} k={i.name}>
                {i.expiresOn ? <>{niceDate(i.expiresOn)} <Expiry days={i.daysLeft} /></> : 'No expiry'}
              </KV>
            ))}
        </div>
      </div>

      <WeekPicker monday={monday} onChange={setMonday} />

      <div className="detail-grid">
        <div className="card" style={{ gap: 8 }}>
          <h2>Availability</h2>
          <AvailabilityBoxes monday={monday} byDate={avail} />
          <p className="muted" style={{ fontSize: 13 }}>Green = available, grey = off, white = not set yet.</p>
        </div>

        <div className="card" style={{ gap: 6 }}>
          <div className="row"><h2>Hours</h2><b>{hoursText(hours.totalMinutes)}</b></div>
          {hours.entries.length === 0 ? <p className="muted">No hours recorded this week.</p> : hours.entries.map(e => (
            <div key={e.time_entry_id} className="kv">
              <span className="muted">{niceDate(e.work_date)}</span>
              <span>
                {e.start_time} – {e.end_time ?? 'not finished'} · <b>{hoursText(e.minutes)}</b>
                {e.is_edited && <> <span className="chip warn" title={e.changes?.[0] ? `was ${e.changes[0].oldStart ?? '—'} – ${e.changes[0].oldEnd ?? '—'}` : ''}>Edited</span></>}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="detail-grid">
        <div className="card" style={{ gap: 6 }}>
          <div className="row"><h2>Run sheets</h2><span className="chip info">Coming in Version 3</span></div>
          <p className="muted">Photos of each day's run sheet will show here, with a "Download week" button.</p>
        </div>
        <div className="card" style={{ gap: 6 }}>
          <div className="row"><h2>Invoices and payments</h2><span className="chip info">Coming in Version 2</span></div>
          <p className="muted">Invoices this driver sends you, and what you've paid.</p>
          <Link to="/contractor/payments" className="ghost quick" style={{ alignSelf: 'flex-start' }}>Open Payments</Link>
        </div>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {!driver.is_owner_driver && (
        <button className="ghost danger-text" style={{ alignSelf: 'flex-start' }} onClick={toggleStatus}>
          {driver.driver_status === 'active' ? 'Deactivate driver' : 'Activate driver'}
        </button>
      )}
    </>
  );
}
