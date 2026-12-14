import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { niceDate } from '../../utils/dates.js';

const STATES = ['', 'QLD', 'NSW', 'VIC', 'SA', 'WA', 'TAS', 'NT', 'ACT'];
const CLASSES = ['', 'C', 'LR', 'MR', 'HR', 'HC', 'MC'];

export default function MyProfile() {
  const [p, setP] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  function fill(row) {
    setP(row);
    setForm({
      fullName: row.full_name ?? '', phone: row.phone ?? '', abn: row.abn ?? '', homeAddress: row.home_address ?? '',
      emergencyName: row.emergency_name ?? '', emergencyRelationship: row.emergency_relationship ?? '', emergencyPhone: row.emergency_phone ?? '',
      licenceNumber: row.licence_number ?? '', licenceState: row.licence_state ?? '', licenceClass: row.licence_class ?? '',
      licenceExpiry: row.licence_expiry ?? '', ownCompanyName: row.own_company_name ?? '', ownCompanyAcn: row.own_company_acn ?? '',
      ownCompanyAbn: row.own_company_abn ?? '', useCompanyOnInvoice: !!row.use_company_on_invoice,
    });
  }

  useEffect(() => { api('/me/driver-profile').then(fill).catch(err => setError(err.message)); }, []);

  function update(e) {
    const { name, value, type, checked } = e.target;
    setSaved(false);
    setForm(f => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      fill(await api('/me/driver-profile', { method: 'PATCH', body: form }));
      setSaved(true);
    } catch (err) {
      const first = err.errors && Object.values(err.errors)[0]?.[0];
      setError(first || err.message);
    }
  }

  if (!form) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;

  const days = p.licence_days_left;
  const initials = p.full_name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();

  return (
    <form className="card" onSubmit={handleSubmit} style={{ maxWidth: 640, gap: 12 }}>
      <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}>
        <div className="avatar" aria-hidden="true">{initials}</div>
        <div>
          <h1>{p.full_name}</h1>
          <p className="muted">Driving for {p.contractor_name}{p.regular_truck_rego ? ` · usual truck ${p.regular_truck_rego}` : ''}</p>
        </div>
      </div>

      {days != null && days <= 30 && (
        <p className={`chip ${days < 0 ? 'off' : 'warn'}`} style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }} role="alert">
          {days < 0 ? 'Your licence has expired.' : `Your licence expires in ${days} day${days === 1 ? '' : 's'} (${niceDate(p.licence_expiry)}).`} Please renew it.
        </p>
      )}

      <h2>About you</h2>
      <label>Full name *<input name="fullName" required value={form.fullName} onChange={update} /></label>
      <div className="two-col">
        <label>Email<input value={p.email} disabled /></label>
        <label>Mobile<input type="tel" name="phone" value={form.phone} onChange={update} /></label>
      </div>
      <label>Home address<input name="homeAddress" value={form.homeAddress} onChange={update} /></label>
      <label>Your ABN<input name="abn" inputMode="numeric" value={form.abn} onChange={update} /></label>

      <h2>Licence</h2>
      <div className="two-col">
        <label>Licence number<input name="licenceNumber" value={form.licenceNumber} onChange={update} /></label>
        <label>Expiry<input type="date" name="licenceExpiry" value={form.licenceExpiry} onChange={update} /></label>
        <label>State<select name="licenceState" value={form.licenceState} onChange={update}>{STATES.map(s => <option key={s} value={s}>{s || '—'}</option>)}</select></label>
        <label>Class<select name="licenceClass" value={form.licenceClass} onChange={update}>{CLASSES.map(c => <option key={c} value={c}>{c || '—'}</option>)}</select></label>
      </div>

      <h2>Emergency contact</h2>
      <div className="two-col">
        <label>Name<input name="emergencyName" value={form.emergencyName} onChange={update} /></label>
        <label>Relationship<input name="emergencyRelationship" value={form.emergencyRelationship} onChange={update} /></label>
      </div>
      <label>Phone<input type="tel" name="emergencyPhone" value={form.emergencyPhone} onChange={update} /></label>

      <h2>Your own company (optional)</h2>
      <label>Company name<input name="ownCompanyName" value={form.ownCompanyName} onChange={update} /></label>
      <div className="two-col">
        <label>ACN<input name="ownCompanyAcn" inputMode="numeric" value={form.ownCompanyAcn} onChange={update} /></label>
        <label>ABN<input name="ownCompanyAbn" inputMode="numeric" value={form.ownCompanyAbn} onChange={update} /></label>
      </div>
      <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <input type="checkbox" name="useCompanyOnInvoice" checked={form.useCompanyOnInvoice} onChange={update} style={{ minHeight: 0, width: 20, height: 20 }} />
        Use my company on invoices
      </label>

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn">{saved ? 'Saved ✓' : 'Save profile'}</button>
    </form>
  );
}
