import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import WeekPicker from '../../components/WeekPicker.jsx';
import { addDays, mondayOf, niceDate, todayISO, weekDays } from '../../utils/dates.js';

export default function MyShifts() {
  const [monday, setMonday] = useState(mondayOf(todayISO()));
  const [shifts, setShifts] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/me/shifts?from=${monday}&to=${addDays(monday, 6)}`)
      .then(setShifts)
      .catch(err => setError(err.message));
  }, [monday]);

  return (
    <>
      <h1>My shifts</h1>
      <WeekPicker monday={monday} onChange={setMonday} />
      {error && <p className="error" role="alert">{error}</p>}

      {weekDays(monday).map(day => {
        const dayShifts = shifts.filter(s => s.shift_date === day);
        return (
          <div key={day} className="card" style={day === todayISO() ? { borderColor: 'var(--blue)' } : undefined}>
            <div className="row">
              <h2>{niceDate(day)}</h2>
              {day === todayISO() && <span className="chip info">Today</span>}
            </div>
            {dayShifts.length === 0 ? <p className="muted">No shift</p> : dayShifts.map(s => (
              <div key={s.shift_id} className="shift">
                <b style={{ fontSize: 18 }}>Start {s.start_time}</b>
                <p><b>{s.site_name}</b>{s.site_address ? ` · ${s.site_address}` : ''}</p>
                <p className="muted">
                  {s.truck_rego ? `Truck ${s.truck_rego}${s.truck_name ? ` (${s.truck_name})` : ''}` : 'Truck to be confirmed'}
                  {s.vehicle_type ? ` · ${s.vehicle_type}` : ''}
                </p>
                {s.shift_description && <p className="chip info" style={{ whiteSpace: 'normal', alignSelf: 'flex-start' }}>{s.shift_description}</p>}
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}
