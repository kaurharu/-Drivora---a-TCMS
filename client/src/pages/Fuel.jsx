import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import FileViewer from '../components/FileViewer.jsx';
import { TrashIcon } from '../components/Icons.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { addDays, niceDate, todayISO } from '../utils/dates.js';
import { uploadFile } from '../utils/upload.js';

const money = (n) => Number(n).toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });
const empty = { date: todayISO(), amount: '', litres: '', odometer: '' };

// Drivers and contractors use the same page
export default function Fuel() {
  const { user } = useAuth();
  const [trucks, setTrucks] = useState(null);
  const [truckId, setTruckId] = useState('');
  const [form, setForm] = useState(empty);
  const [receipt, setReceipt] = useState(null);
  const [records, setRecords] = useState([]);
  const [message, setMessage] = useState('');
  const [view, setView] = useState(null); // the file open in the viewer
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null);
  const fileRef = useRef(null);
  const today = todayISO();

  useEffect(() => {
    api('/fuel/trucks').then(list => {
      setTrucks(list);
      if (list[0]) setTruckId(String(list[0].truck_id));
    }).catch(err => setError(err.message));
  }, []);

  const load = useCallback(() => {
    if (!truckId) return;
    api(`/fuel?truckId=${truckId}`).then(setRecords).catch(err => setError(err.message));
  }, [truckId]);
  useEffect(() => { load(); }, [load]);

  const update = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  const numOrNull = (v) => v === '' ? null : Number(v);

  async function save(e) {
    e.preventDefault();
    setError(''); setMessage('');
    if (!(Number(form.amount) > 0)) return setError('Enter the amount from the receipt.');
    setBusy(true);
    try {
      const { fuelId } = await api('/fuel', { method: 'POST', body: {
        truckId: Number(truckId), fuelDate: form.date, amount: Number(form.amount),
        litres: numOrNull(form.litres), odometer: form.odometer === '' ? null : Math.round(Number(form.odometer)),
      } });
      if (receipt) {
        try { await uploadFile(`/fuel/${fuelId}/receipt`, receipt, 'PUT'); }
        catch (err) { setError(`Fuel saved, but the receipt didn't upload: ${err.message}`); }
      }
      setForm(empty); setReceipt(null);
      if (fileRef.current) fileRef.current.value = '';
      setMessage('Fuel saved.');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id) {
    try { await api(`/fuel/${id}`, { method: 'DELETE' }); load(); }
    catch (err) { setError(err.message); }
  }

  if (trucks === null) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  if (trucks.length === 0) return (<><h1>Add fuel</h1><div className="card"><p className="muted">There are no trucks yet. {user?.role === 'contractor' ? 'Add one on the Trucks page first.' : 'Ask your contractor to add one.'}</p></div></>);

  const rego = trucks.find(t => String(t.truck_id) === truckId)?.registration_number ?? '';

  return (
    <>
      {view && <FileViewer {...view} onClose={() => setView(null)} />}
      <h1>Add fuel</h1>

      <form className="card" onSubmit={save} style={{ gap: 10, maxWidth: 640 }}>
        <label>Truck
          <select value={truckId} onChange={e => setTruckId(e.target.value)}>
            {trucks.map(t => <option key={t.truck_id} value={t.truck_id}>{t.registration_number}{t.truck_name ? ` · ${t.truck_name}` : ''}</option>)}
          </select>
        </label>
        <div className="two-col">
          <label>Date<input type="date" name="date" value={form.date} min={addDays(today, -60)} max={today} onChange={update} /></label>
          <label>Amount ($) *<input name="amount" type="number" min="0" step="0.01" inputMode="decimal" value={form.amount} onChange={update} placeholder="e.g. 182.40" /></label>
          <label>Litres (optional)<input name="litres" type="number" min="0" step="0.01" inputMode="decimal" value={form.litres} onChange={update} placeholder="e.g. 96" /></label>
          <label>Odometer (optional)<input name="odometer" type="number" min="0" inputMode="numeric" value={form.odometer} onChange={update} placeholder="e.g. 152340" /></label>
        </div>
        <label>Receipt photo or PDF (optional)
          <input ref={fileRef} type="file" accept="image/*,application/pdf" onChange={e => setReceipt(e.target.files?.[0] ?? null)} />
        </label>
        {message && <p className="chip ok" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }} role="status">{message}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save fuel'}</button>
      </form>

      <div className="card" style={{ gap: 0, maxWidth: 640 }}>
        <h2 style={{ marginBottom: 6 }}>Recent fuel · {rego}</h2>
        {records.length === 0 ? <p className="muted">No fuel recorded for this truck yet.</p> : records.map(r => (
          <div key={r.fuel_id} className="kv">
            <span>
              <b>{niceDate(r.fuel_date)} · {r.mine ? 'You' : r.entered_by_name}</b><br />
              <span className="muted" style={{ fontSize: 13 }}>
                {r.litres ? `${Number(r.litres)} L · ` : ''}{r.odometer != null ? `${r.odometer.toLocaleString('en-AU')} km · ` : ''}
                {r.has_receipt ? <button type="button" className="link-btn" onClick={() => setView({ src: `/api/fuel/${r.fuel_id}/receipt`, title: 'Fuel receipt' })}>Receipt</button> : 'No receipt'}
              </span>
            </span>
            <span className="btn-row">
              <b>{money(r.amount)}</b>
              {(r.mine || user?.role === 'contractor') && (
                <button className="icon-btn-sm red" title="Delete this fuel record" aria-label="Delete this fuel record"
                  onClick={() => setAsk({ title: 'Delete this fuel record?', message: `${niceDate(r.fuel_date)} · ${money(r.amount)}`, confirmLabel: 'Yes, delete', onConfirm: () => remove(r.fuel_id) })}>
                  <TrashIcon />
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}
