import { useEffect, useState } from 'react';
import { api } from '../../api.js';

const STATUS = {
  active: { label: 'Active', cls: 'ok' },
  in_service: { label: 'In service', cls: 'warn' },
  inactive: { label: 'Inactive', cls: 'off' },
};
const TYPES = ['Rigid', 'Semi', 'B-double', 'Van', 'Ute'];
const EMPTY = { registrationNumber: '', truckName: '', make: '', model: '', year: '', vehicleType: 'Rigid' };

export default function Trucks() {
  const [trucks, setTrucks] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/trucks')
      .then(setTrucks)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const update = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  async function addTruck(e) {
    e.preventDefault();
    setError('');
    try {
      // The server expects year as a number, or nothing
      const body = { ...form, year: form.year ? Number(form.year) : undefined };
      const truck = await api('/trucks', { method: 'POST', body });
      setTrucks(list => [...list, truck].sort((a, b) => a.registration_number.localeCompare(b.registration_number)));
      setForm(EMPTY);
      setShowForm(false);
    } catch (err) {
      setError(err.message);
    }
  }

  async function changeStatus(truck, truckStatus) {
    setError('');
    try {
      const updated = await api(`/trucks/${truck.truck_id}`, { method: 'PATCH', body: { truckStatus } });
      setTrucks(list => list.map(t => t.truck_id === updated.truck_id ? updated : t));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <div className="row">
        <h1>Trucks</h1>
        <button className="btn" onClick={() => setShowForm(s => !s)}>{showForm ? 'Close' : '+ Add truck'}</button>
      </div>

      {showForm && (
        <form className="card" onSubmit={addTruck} style={{ gap: 12, maxWidth: 560 }}>
          <h2>Add a truck</h2>
          <div className="two-col">
            <label>Rego *<input name="registrationNumber" required value={form.registrationNumber} onChange={update} /></label>
            <label>Type *
              <select name="vehicleType" value={form.vehicleType} onChange={update}>
                {TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </label>
          </div>
          <label>Nickname<input name="truckName" value={form.truckName} onChange={update} placeholder="e.g. Big Blue" /></label>
          <div className="two-col">
            <label>Make<input name="make" value={form.make} onChange={update} /></label>
            <label>Model<input name="model" value={form.model} onChange={update} /></label>
          </div>
          <label>Year<input name="year" type="number" min="1950" max="2100" value={form.year} onChange={update} /></label>
          <button className="btn">Save truck</button>
        </form>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      {loading ? <p className="muted">Loading…</p> : trucks.length === 0 ? (
        <div className="card"><p className="muted">No trucks yet.</p></div>
      ) : (
        <div className="grid">
          {trucks.map(t => (
            <div className="card" key={t.truck_id}>
              <div className="row">
                <h2>{t.registration_number}{t.truck_name ? ` · ${t.truck_name}` : ''}</h2>
                <span className={`chip ${STATUS[t.truck_status]?.cls ?? 'off'}`}>{STATUS[t.truck_status]?.label ?? t.truck_status}</span>
              </div>
              <p className="muted">{[t.vehicle_type, t.make, t.model, t.year].filter(Boolean).join(' · ')}</p>
              <label>Status
                <select value={t.truck_status} onChange={e => changeStatus(t, e.target.value)}>
                  {Object.entries(STATUS).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
                </select>
              </label>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
