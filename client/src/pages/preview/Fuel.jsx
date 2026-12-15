import { useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import PreviewBanner from '../../components/PreviewBanner.jsx';
import { niceDate, todayISO } from '../../utils/dates.js';
import { money, SAMPLE_FUEL, SAMPLE_TRUCKS } from './sample.js';

// Drivers and contractors use the same form
export default function Fuel() {
  const { user } = useAuth();
  const [records, setRecords] = useState(SAMPLE_FUEL);
  const [form, setForm] = useState({ truck: SAMPLE_TRUCKS[0].rego, date: todayISO(), amount: '', litres: '', odometer: '' });
  const [receipt, setReceipt] = useState(null);
  const [message, setMessage] = useState('');
  const fileRef = useRef(null);

  const update = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  function save(e) {
    e.preventDefault();
    if (!(Number(form.amount) > 0)) return setMessage('Enter the amount from the receipt.');
    setRecords(list => [{ id: Date.now(), date: form.date, truck: form.truck, who: user?.name ?? 'You', amount: Number(form.amount), litres: Number(form.litres) || null, receipt: !!receipt }, ...list]);
    setForm(f => ({ ...f, amount: '', litres: '', odometer: '' }));
    setReceipt(null);
    if (fileRef.current) fileRef.current.value = '';
    setMessage('Saved (preview only).');
  }

  const shown = records.filter(r => r.truck === form.truck);

  return (
    <>
      <h1>Add fuel</h1>
      <PreviewBanner version={3} />

      <form className="card" onSubmit={save} style={{ gap: 10, maxWidth: 640 }}>
        <label>Truck
          <select name="truck" value={form.truck} onChange={update}>
            {SAMPLE_TRUCKS.map(t => <option key={t.id} value={t.rego}>{t.rego} · {t.name}</option>)}
          </select>
        </label>
        <div className="two-col">
          <label>Date<input type="date" name="date" value={form.date} onChange={update} /></label>
          <label>Amount ($) *<input name="amount" type="number" min="0" step="0.01" inputMode="decimal" value={form.amount} onChange={update} placeholder="e.g. 182.40" /></label>
          <label>Litres (optional)<input name="litres" type="number" min="0" step="0.1" inputMode="decimal" value={form.litres} onChange={update} placeholder="e.g. 96" /></label>
          <label>Odometer (optional)<input name="odometer" type="number" min="0" inputMode="numeric" value={form.odometer} onChange={update} placeholder="e.g. 152340" /></label>
        </div>
        <label>Receipt photo or PDF
          <input ref={fileRef} type="file" accept="image/*,application/pdf" capture="environment" onChange={e => setReceipt(e.target.files?.[0] ?? null)} />
        </label>
        {message && <p className="chip info" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }} role="status">{message}</p>}
        <button className="btn">Save fuel</button>
      </form>

      <div className="card" style={{ gap: 0, maxWidth: 640 }}>
        <h2 style={{ marginBottom: 6 }}>Recent fuel · {form.truck}</h2>
        {shown.length === 0 ? <p className="muted">No fuel recorded for this truck yet.</p> : shown.map(r => (
          <div key={r.id} className="kv">
            <span>
              <b>{niceDate(r.date)} · {r.who}</b><br />
              <span className="muted" style={{ fontSize: 13 }}>{r.litres ? `${r.litres} L · ` : ''}{r.receipt ? 'Receipt attached' : 'No receipt'}</span>
            </span>
            <b>{money(r.amount)}</b>
          </div>
        ))}
      </div>
    </>
  );
}
