import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { addDays, hoursText, mondayOf, niceDate, todayISO } from '../../utils/dates.js';

export default function Home() {
  const { user } = useAuth();
  const today = todayISO();
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const [shifts, setShifts] = useState([]);
  const [hours, setHours] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api(`/shifts?from=${monday}&to=${sunday}`),
      api(`/team/hours?from=${monday}&to=${sunday}`),
      api('/drivers?status=active'),
    ]).then(([s, h, d]) => { setShifts(s); setHours(h); setDrivers(d); })
      .catch(err => setError(err.message));
  }, [monday, sunday]);

  const live = shifts.filter(s => s.shift_status !== 'cancelled');
  const todays = live.filter(s => s.shift_date === today);
  const needsDriver = live.filter(s => s.shift_status === 'open' && s.shift_date >= today);
  const firstName = (user?.name ?? '').split(' ')[0];

  return (
    <>
      <div>
        <p className="muted">{niceDate(today)}</p>
        <h1>Hello, {firstName}</h1>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="stats">
        <div className="card"><b className="big">{todays.length}</b><span className="muted">Shifts today</span></div>
        <div className="card"><b className="big">{needsDriver.length}</b><span className="muted">Need a driver</span></div>
        <div className="card"><b className="big">{drivers.length}</b><span className="muted">Active drivers</span></div>
        <div className="card"><b className="big">{live.length}</b><span className="muted">Shifts this week</span></div>
      </div>

      <div className="card">
        <div className="row"><h2>Needs attention</h2><Link to="/contractor/shifts" className="ghost quick">All shifts</Link></div>
        {needsDriver.length === 0 ? <p className="muted">Every upcoming shift this week has its drivers. 👍</p> :
          needsDriver.map(s => (
            <div key={s.shift_id} className="row">
              <span>{niceDate(s.shift_date)} · {s.start_time} · {s.site_name}</span>
              <span className="chip warn">{s.drivers.length}/{s.required_drivers}</span>
            </div>
          ))}
      </div>

      <div className="card">
        <h2>Hours this week</h2>
        {hours.length === 0 ? <p className="muted">No drivers yet.</p> : hours.map(h => (
          <Link key={h.driver_id} to={`/contractor/drivers/${h.driver_id}`} className="row" style={{ color: 'inherit', textDecoration: 'none', minHeight: 36 }}>
            <span>{h.full_name}{h.is_owner_driver ? ' (you)' : ''}</span>
            <span>
              {h.days_not_finished > 0 && <span className="chip warn" style={{ marginRight: 6 }}>not finished</span>}
              <b>{hoursText(h.total_minutes)}</b> <span className="muted">· {h.days_worked} day{h.days_worked === 1 ? '' : 's'}</span>
            </span>
          </Link>
        ))}
      </div>

      <div className="row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
        <Link className="ghost quick" to="/contractor/shifts/new">+ Shift</Link>
        <Link className="ghost quick" to="/contractor/drivers/new">+ Driver</Link>
        <Link className="ghost quick" to="/contractor/trucks">Trucks</Link>
        <Link className="ghost quick" to="/contractor/sites">Sites</Link>
      </div>
    </>
  );
}
