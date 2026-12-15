import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Avatar from '../../components/Avatar.jsx';
import AvailabilityBoxes from '../../components/AvailabilityBoxes.jsx';
import WeekPicker from '../../components/WeekPicker.jsx';
import { addDays, mondayOf, todayISO } from '../../utils/dates.js';

export default function Drivers() {
  const [drivers, setDrivers] = useState([]);
  const [picked, setPicked] = useState(todayISO());          // the date chosen on the calendar
  const monday = mondayOf(picked);                             // ...and the week it falls in
  const [avail, setAvail] = useState({});   // driverId -> { date: status }
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/drivers')
      .then(setDrivers)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    api(`/team/availability?from=${monday}&to=${addDays(monday, 6)}`).then(rows => {
      const map = {};
      for (const r of rows) (map[r.driver_id] ??= {})[r.available_date] = r.availability_status;
      setAvail(map);
    }).catch(() => {});
  }, [monday]);

  const thisWeek = mondayOf(todayISO());

  return (
    <>
      <div className="row">
        <h1>Drivers</h1>
        <Link to="/contractor/drivers/new" className="btn quick">+ Add driver</Link>
      </div>

      <div className="card" style={{ gap: 10 }}>
        <b>Availability</b>
        <div className="avail-pick">
          <label>Show the week of
            <input type="date" value={picked} onChange={e => e.target.value && setPicked(e.target.value)} />
          </label>
          {monday !== thisWeek && <button className="ghost" onClick={() => setPicked(todayISO())}>Back to this week</button>}
        </div>
        <WeekPicker monday={monday} onChange={(m) => setPicked(m)} />
        <p className="muted" style={{ fontSize: 13 }}>Pick any date to see that week. Green = available, grey = off, white = not set yet. The day you picked is outlined.</p>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {loading ? <p className="muted">Loading…</p> : drivers.length === 0 ? (
        <div className="card"><p className="muted">No drivers yet. Add your first driver.</p></div>
      ) : (
        <div className="grid">
          {drivers.map(d => (
            <Link key={d.driver_id} to={`/contractor/drivers/${d.driver_id}`} className="card" style={{ textDecoration: 'none', color: 'inherit', gap: 10 }}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <span style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
                  <Avatar photo={d.photo} name={d.full_name} size={44} />
                  <span style={{ minWidth: 0 }}>
                    <h2>{d.full_name}{d.is_owner_driver ? ' (you)' : ''}</h2>
                    <span className="muted" style={{ fontSize: 13 }}>{d.phone || d.email}</span>
                  </span>
                </span>
                <span className={`chip ${d.driver_status === 'active' ? 'ok' : 'off'}`}>{d.driver_status === 'active' ? 'Active' : 'Inactive'}</span>
              </div>
              <AvailabilityBoxes monday={monday} byDate={avail[d.driver_id]} highlight={picked} />
              <p className="muted" style={{ fontSize: 13 }}>
                {d.regular_truck_rego ? `Usual truck ${d.regular_truck_rego}` : 'No usual truck'}
                {d.licence_class ? ` · Licence ${d.licence_class}` : ''}
              </p>
              {!d.last_login && !d.is_owner_driver && <span className="chip warn" style={{ alignSelf: 'flex-start' }}>Hasn't signed in yet</span>}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
