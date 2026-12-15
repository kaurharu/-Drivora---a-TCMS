import { useEffect, useState } from 'react';
import { Link, useMatch, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { todayISO } from '../../utils/dates.js';
import PlanWeek from './PlanWeek.jsx';

const TYPES = ['', 'Rigid', 'Semi', 'B-double', 'Van', 'Ute'];

// One page file, three jobs (the address decides which):
//   /contractor/shifts/new        -> add one shift (and allocate it)
//   /contractor/shifts/12/edit    -> change shift 12
//   /contractor/shifts/plan       -> plan a whole week
export default function NewShift() {
  const isPlan = useMatch('/contractor/shifts/plan');
  const { id } = useParams();
  if (isPlan) return <PlanWeek />;
  return <ShiftForm key={id ?? 'new'} editId={id ? Number(id) : null} />;
}

// Who can drive on a given day: loads drivers, trucks, who is off and who is already busy
function useDayOptions(date) {
  const [drivers, setDrivers] = useState([]);
  const [trucks, setTrucks] = useState([]);
  const [off, setOff] = useState({});      // driverId -> note
  const [busy, setBusy] = useState({ drivers: [], trucks: [] });

  useEffect(() => {
    api('/drivers?status=active').then(setDrivers).catch(() => {});
    api('/trucks?status=active').then(setTrucks).catch(() => {});
  }, []);

  useEffect(() => {
    if (!date) return;
    api(`/team/availability?from=${date}&to=${date}`).then(rows => {
      const map = {};
      rows.filter(r => r.availability_status === 'unavailable').forEach(r => { map[r.driver_id] = r.notes || 'off'; });
      setOff(map);
    }).catch(() => {});
    api(`/shifts?from=${date}&to=${date}`).then(shifts => {
      const live = shifts.filter(s => s.shift_status !== 'cancelled').flatMap(s => s.drivers);
      setBusy({ drivers: live.map(d => d.driverId), trucks: live.map(d => d.truckId).filter(Boolean) });
    }).catch(() => {});
  }, [date]);

  const driverLabel = (d) => {
    const name = d.full_name + (d.is_owner_driver ? ' (me)' : '');
    if (off[d.driver_id]) return `${name} · off this day`;
    if (busy.drivers.includes(d.driver_id)) return `${name} · already on a shift`;
    return `${name} · available`;
  };
  const truckLabel = (t) => `${t.registration_number}${t.vehicle_type ? ` · ${t.vehicle_type}` : ''}${busy.trucks.includes(t.truck_id) ? ' · booked' : ''}`;

  return { drivers, trucks, off, busy, driverLabel, truckLabel };
}

function ShiftForm({ editId }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [sites, setSites] = useState(null);
  const [shift, setShift] = useState(null);   // the shift being edited
  const [form, setForm] = useState({
    siteId: '', shiftDate: params.get('date') || todayISO(), startTime: '06:00',
    vehicleType: 'Rigid', requiredDrivers: 1, shiftDescription: '', driverId: '', truckId: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const opts = useDayOptions(form.shiftDate);

  useEffect(() => {
    api('/sites?status=active').then(list => {
      setSites(list);
      if (!editId && list[0]) setForm(f => ({ ...f, siteId: f.siteId || String(list[0].site_id) }));
    }).catch(err => setError(err.message));
    if (editId) {
      api(`/shifts/${editId}`).then(s => {
        setShift(s);
        setForm(f => ({
          ...f, siteId: String(s.site_id), shiftDate: s.shift_date, startTime: s.start_time,
          vehicleType: s.vehicle_type ?? '', requiredDrivers: s.required_drivers, shiftDescription: s.shift_description ?? '',
        }));
      }).catch(err => setError(err.message));
    }
  }, [editId]);

  const update = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError(''); setSaving(true);
    const body = {
      siteId: Number(form.siteId), shiftDate: form.shiftDate, startTime: form.startTime,
      vehicleType: form.vehicleType, requiredDrivers: Number(form.requiredDrivers), shiftDescription: form.shiftDescription,
    };
    if (!editId && form.driverId) {
      body.driverId = Number(form.driverId);
      if (form.truckId) body.truckId = Number(form.truckId);
    }
    try {
      if (editId) await api(`/shifts/${editId}`, { method: 'PATCH', body });
      else await api('/shifts', { method: 'POST', body });
      navigate(`/contractor/shifts?week=${form.shiftDate}`);
    } catch (err) {
      setError(err.message); // e.g. "Mia Nguyen is unavailable that day"
    } finally {
      setSaving(false);
    }
  }

  if (sites === null || (editId && !shift)) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  if (sites.length === 0) {
    return (
      <div className="card" style={{ maxWidth: 560 }}>
        <h1>New shift</h1>
        <p className="muted">You need a site first.</p>
        <Link to="/contractor/sites" className="btn quick" style={{ alignSelf: 'flex-start' }}>+ Add a site</Link>
      </div>
    );
  }

  const chosenOff = form.driverId && opts.off[Number(form.driverId)];

  return (
    <form className="card" onSubmit={handleSubmit} style={{ maxWidth: 560, gap: 12 }}>
      <div className="row">
        <h1>{editId ? 'Edit shift' : 'New shift'}</h1>
        <span className="btn-row">
          {!editId && <Link to="/contractor/shifts/plan" className="ghost quick">Plan a week</Link>}
          <Link to="/contractor/shifts" className="ghost quick">Cancel</Link>
        </span>
      </div>

      <label>Site *
        <select name="siteId" required value={form.siteId} onChange={update}>
          {sites.map(s => <option key={s.site_id} value={s.site_id}>{s.site_name}</option>)}
        </select>
      </label>
      <Link to="/contractor/sites" className="ghost quick" style={{ alignSelf: 'flex-start' }}>+ New site</Link>

      <div className="two-col">
        <label>Date *<input type="date" name="shiftDate" required value={form.shiftDate} onChange={update} /></label>
        <label>Start time *<input type="time" name="startTime" required value={form.startTime} onChange={update} /></label>
        <label>Vehicle type
          <select name="vehicleType" value={form.vehicleType} onChange={update}>
            {TYPES.map(t => <option key={t} value={t}>{t || 'Any'}</option>)}
          </select>
        </label>
        <label>Drivers needed<input type="number" name="requiredDrivers" min="1" max="20" value={form.requiredDrivers} onChange={update} placeholder="1" /></label>
      </div>
      <p className="muted">No finish time: drivers record when they actually finish.</p>
      <label>Notes for the driver<input name="shiftDescription" value={form.shiftDescription} onChange={update} placeholder="e.g. Dock 4, ask for Sam" /></label>

      {editId ? (
        <div className="card" style={{ background: 'var(--bg)', gap: 6 }}>
          <b>Drivers on this shift</b>
          {shift.drivers.length === 0
            ? <p className="muted">Nobody yet.</p>
            : shift.drivers.map(d => <p key={d.assignmentId}>{d.driverName}{d.truckRego ? ` · ${d.truckRego}` : ''}</p>)}
          <p className="muted" style={{ fontSize: 13 }}>Add or remove drivers on the Shifts page.</p>
        </div>
      ) : (
        <>
          <h2 style={{ marginTop: 4 }}>Allocate (optional)</h2>
          <label>Driver
            <select name="driverId" value={form.driverId} onChange={update}>
              <option value="">Nobody yet</option>
              {opts.drivers.map(d => <option key={d.driver_id} value={d.driver_id}>{opts.driverLabel(d)}</option>)}
            </select>
          </label>
          <label>Truck
            <select name="truckId" value={form.truckId} onChange={update} disabled={!form.driverId}>
              <option value="">No truck</option>
              {opts.trucks.map(t => <option key={t.truck_id} value={t.truck_id}>{opts.truckLabel(t)}</option>)}
            </select>
          </label>
          {chosenOff && <p className="warn-text">This driver is off on that day ({chosenOff}). Choose someone else.</p>}
        </>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={saving}>{saving ? 'Saving…' : editId ? 'Save changes' : 'Save shift'}</button>
    </form>
  );
}
