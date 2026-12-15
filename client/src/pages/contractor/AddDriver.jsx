import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';

const EMPTY = { fullName: '', email: '', phone: '', joiningDate: '', regularTruckId: '', startingPassword: '' };

export default function AddDriver() {
  const [form, setForm] = useState(EMPTY);
  const [trucks, setTrucks] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { api('/trucks?status=active').then(setTrucks).catch(() => {}); }, []);

  const update = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const body = { ...form, regularTruckId: form.regularTruckId ? Number(form.regularTruckId) : undefined };
      setCreated(await api('/drivers', { method: 'POST', body }));
    } catch (err) {
      setError(err.errors?.startingPassword ? 'Starting password needs 8+ characters with a letter and a number' : err.message);
    } finally {
      setBusy(false);
    }
  }

  // Phones get the share sheet (SMS, WhatsApp, email...). Laptops copy to the clipboard.
  async function share() {
    if (navigator.share) {
      try { await navigator.share({ title: 'Your Drivora login', text: created.inviteMessage }); } catch { /* cancelled */ }
    } else {
      await navigator.clipboard?.writeText(created.inviteMessage);
      setCopied(true);
    }
  }

  if (created) {
    return (
      <div className="card" style={{ maxWidth: 560 }}>
        <span className="chip ok" style={{ alignSelf: 'flex-start' }}>Driver added</span>
        <h1>{form.fullName}</h1>
        <p className="muted">Send them this message so they can sign in:</p>
        <pre style={{ whiteSpace: 'pre-wrap', background: 'var(--bg)', padding: 12, borderRadius: 10, margin: 0, fontFamily: 'inherit' }}>{created.inviteMessage}</pre>
        <button className="btn" onClick={share}>{copied ? 'Copied ✓' : 'Share login details'}</button>
        <a className="ghost" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}
           href={`mailto:${created.email}?subject=${encodeURIComponent('Your Drivora login')}&body=${encodeURIComponent(created.inviteMessage)}`}>Send by email</a>
        <Link to="/contractor/drivers" className="ghost quick">Back to drivers</Link>
      </div>
    );
  }

  return (
    <form className="card" onSubmit={handleSubmit} style={{ maxWidth: 560, gap: 12 }}>
      <div className="row">
        <h1>Add driver</h1>
        <Link to="/contractor/drivers" className="ghost quick">Cancel</Link>
      </div>
      <label>Full name *<input name="fullName" required value={form.fullName} onChange={update} /></label>
      <label>Email (used to sign in) *<input type="email" name="email" required value={form.email} onChange={update} /></label>
      <label>Mobile<input type="tel" name="phone" value={form.phone} onChange={update} /></label>
      <div className="two-col">
        <label>Start date<input type="date" name="joiningDate" value={form.joiningDate} onChange={update} /></label>
        <label>Usual truck
          <select name="regularTruckId" value={form.regularTruckId} onChange={update}>
            <option value="">None</option>
            {trucks.map(t => <option key={t.truck_id} value={t.truck_id}>{t.registration_number}{t.truck_name ? ` · ${t.truck_name}` : ''}</option>)}
          </select>
        </label>
      </div>
      <label>Starting password *
        <input name="startingPassword" required minLength={8} value={form.startingPassword} onChange={update} />
        <span className="muted" style={{ fontWeight: 400 }}>8+ characters with a letter and a number. They'll change it when they first sign in.</span>
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Adding…' : 'Add driver'}</button>
    </form>
  );
}
