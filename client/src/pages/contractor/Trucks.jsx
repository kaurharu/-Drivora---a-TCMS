import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { niceDate } from '../../utils/dates.js';
import { EditIcon } from '../../components/Icons.jsx';

const STATUS = {
  active: { label: 'Active', cls: 'ok' },
  in_service: { label: 'In service', cls: 'warn' },
  inactive: { label: 'Inactive', cls: 'off' },
};
const TYPES = ['Rigid', 'Semi', 'B-double', 'Van', 'Ute'];
const EMPTY = { registrationNumber: '', truckName: '', make: '', model: '', year: '', vehicleType: 'Rigid', regoExpiry: '', serviceDue: '', truckNotes: '' };

// Turn a truck from the server into the form's fields
const toForm = (t) => ({
  registrationNumber: t.registration_number, truckName: t.truck_name ?? '', make: t.make ?? '', model: t.model ?? '',
  year: t.year ?? '', vehicleType: t.vehicle_type, regoExpiry: t.rego_expiry ?? '', serviceDue: t.service_due ?? '', truckNotes: t.truck_notes ?? '',
});

// "Rego expires 5 Jan 2027 · in 21 days" with an orange or red label when it's close
function DueLine({ label, date, days }) {
  if (!date) return <p className="muted" style={{ fontSize: 13 }}>{label}: not added</p>;
  const cls = days < 0 ? 'off' : days <= 30 ? 'warn' : '';
  const when = days < 0 ? `${-days} days ago` : days === 0 ? 'today' : `in ${days} days`;
  return (
    <p style={{ fontSize: 13 }}>
      {label} {niceDate(date)} {cls ? <span className={`chip ${cls}`}>{days < 0 ? 'Overdue' : when}</span> : <span className="muted">· {when}</span>}
    </p>
  );
}

// The add / edit form (the same fields for both)
function TruckForm({ initial, onSave, onCancel, title }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const update = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    try {
      await onSave({ ...form, year: form.year ? Number(form.year) : null });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="card" onSubmit={submit} style={{ gap: 12, maxWidth: 720 }}>
      <h2>{title}</h2>
      <div className="two-col">
        <label>Rego *<input name="registrationNumber" required value={form.registrationNumber} onChange={update} placeholder="e.g. 123ABC" /></label>
        <label>Type *
          <select name="vehicleType" value={form.vehicleType} onChange={update}>
            {TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label>Nickname<input name="truckName" value={form.truckName} onChange={update} placeholder="e.g. Big Blue" /></label>
        <label>Year<input name="year" type="number" min="1950" max="2100" value={form.year} onChange={update} placeholder="e.g. 2021" /></label>
        <label>Make<input name="make" value={form.make} onChange={update} placeholder="e.g. Isuzu" /></label>
        <label>Model<input name="model" value={form.model} onChange={update} placeholder="e.g. FRR" /></label>
        <label>Rego expires<input name="regoExpiry" type="date" value={form.regoExpiry} onChange={update} /></label>
        <label>Next service due<input name="serviceDue" type="date" value={form.serviceDue} onChange={update} /></label>
      </div>
      <label>Notes about this truck
        <textarea name="truckNotes" rows={3} maxLength={1000} value={form.truckNotes} onChange={update}
          placeholder="e.g. Passenger door sticks. Fuel card is in the glovebox." />
        <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>The driver who gets this truck sees these notes on their shift, under "About truck".</span>
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row" style={{ justifyContent: 'flex-start' }}>
        <button className="btn">Save truck</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export default function Trucks() {
  const [trucks, setTrucks] = useState([]);
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const editing = trucks.find(t => t.truck_id === editId);

  useEffect(() => {
    api('/trucks')
      .then(setTrucks)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const putInList = (truck) => setTrucks(list =>
    [...list.filter(t => t.truck_id !== truck.truck_id), truck].sort((a, b) => a.registration_number.localeCompare(b.registration_number)));

  async function addTruck(body) {
    putInList(await api('/trucks', { method: 'POST', body }));
    setAdding(false);
  }

  async function saveTruck(id, body) {
    putInList(await api(`/trucks/${id}`, { method: 'PATCH', body }));
    setEditId(null);
  }

  async function changeStatus(truck, truckStatus) {
    setError('');
    try {
      putInList(await api(`/trucks/${truck.truck_id}`, { method: 'PATCH', body: { truckStatus } }));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <div className="row">
        <h1>Trucks</h1>
        {!adding && <button className="btn" onClick={() => { setAdding(true); setEditId(null); }}>+ Add truck</button>}
      </div>

      {adding && <TruckForm title="Add a truck" initial={EMPTY} onSave={addTruck} onCancel={() => setAdding(false)} />}
      {editing && (
        <TruckForm key={editing.truck_id} title={`Edit ${editing.registration_number}`} initial={toForm(editing)}
          onSave={(body) => saveTruck(editing.truck_id, body)} onCancel={() => setEditId(null)} />
      )}
      {error && <p className="error" role="alert">{error}</p>}

      {loading ? <p className="muted">Loading…</p> : trucks.length === 0 ? (
        <div className="card"><p className="muted">No trucks yet.</p></div>
      ) : (
        <div className="grid">
          {trucks.map(t => (
            <div className={`card ${editId === t.truck_id ? 'editing' : ''}`} key={t.truck_id} style={{ gap: 6 }}>
              <div className="row">
                <h2 className="rego">{t.registration_number}{t.truck_name ? <span className="muted" style={{ fontFamily: 'inherit' }}> · {t.truck_name}</span> : ''}</h2>
                <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span className={`chip ${STATUS[t.truck_status]?.cls ?? 'off'}`}>{STATUS[t.truck_status]?.label ?? t.truck_status}</span>
                  <button className="icon-btn-sm" title="Edit truck" aria-label={`Edit ${t.registration_number}`}
                    onClick={() => { setEditId(t.truck_id); setAdding(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><EditIcon /></button>
                </span>
              </div>
              <p className="muted">{[t.make, t.model, t.year].filter(Boolean).join(' ') || 'Make and model not added'} · {t.vehicle_type}</p>
              <DueLine label="Rego expires" date={t.rego_expiry} days={t.rego_days_left} />
              <DueLine label="Service due" date={t.service_due} days={t.service_days_left} />
              {t.truck_notes && <p className="about-truck" style={{ fontSize: 13 }}><b>Notes</b><br />{t.truck_notes}</p>}
              <label>Status
                <select value={t.truck_status} onChange={e => changeStatus(t, e.target.value)}>
                  {Object.entries(STATUS).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
                </select>
              </label>
            </div>
          ))}
        </div>
      )}
      <p className="muted" style={{ fontSize: 13 }}>Orange means due within 30 days. Fuel records come in Version 3.</p>
    </>
  );
}
