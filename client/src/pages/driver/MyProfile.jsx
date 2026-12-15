import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { niceDate } from '../../utils/dates.js';
import PhotoPicker from '../../components/PhotoPicker.jsx';

const STATES = ['', 'QLD', 'NSW', 'VIC', 'SA', 'WA', 'TAS', 'NT', 'ACT'];
const CLASSES = ['', 'C', 'LR', 'MR', 'HR', 'HC', 'MC'];

// Green / orange / red label for anything that expires (licence, inductions)
function ExpiryChip({ days }) {
  if (days == null) return null;
  if (days < 0) return <span className="chip off">Expired</span>;
  if (days <= 30) return <span className="chip warn">{days} day{days === 1 ? '' : 's'} left</span>;
  return <span className="chip ok">Valid</span>;
}

// The list of site inductions, with a small form to add one
function Inductions() {
  const [list, setList] = useState(null);
  const [form, setForm] = useState({ inductionName: '', completedOn: '', expiresOn: '' });
  const [error, setError] = useState('');

  useEffect(() => { api('/me/driver-profile/inductions').then(setList).catch(err => setError(err.message)); }, []);

  async function add(e) {
    e.preventDefault();
    setError('');
    try {
      const row = await api('/me/driver-profile/inductions', { method: 'POST', body: form });
      setList(l => [...(l ?? []), row]);
      setForm({ inductionName: '', completedOn: '', expiresOn: '' });
    } catch (err) {
      const first = err.errors && Object.values(err.errors)[0]?.[0];
      setError(first || err.message);
    }
  }

  async function remove(id) {
    try {
      await api(`/me/driver-profile/inductions/${id}`, { method: 'DELETE' });
      setList(l => l.filter(i => i.induction_id !== id));
    } catch (err) {
      setError(err.message);
    }
  }

  const update = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  return (
    <div className="card" style={{ maxWidth: 640, gap: 12 }}>
      <h2>Inductions</h2>
      <p className="muted">Site inductions you have done, so your contractor knows where you can work.</p>

      {list === null ? <p className="muted">Loading…</p> : list.length === 0 ? (
        <p className="muted">No inductions added yet.</p>
      ) : (
        <ul className="plain-list">
          {list.map(i => (
            <li key={i.induction_id} className="row">
              <span>
                <b>{i.induction_name}</b><br />
                <span className="muted" style={{ fontSize: 13 }}>
                  {i.completed_on ? `Done ${niceDate(i.completed_on)}` : 'Date not given'}
                  {i.expires_on ? ` · expires ${niceDate(i.expires_on)}` : ' · no expiry'}
                </span>
              </span>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <ExpiryChip days={i.days_left} />
                <button type="button" className="ghost" aria-label={`Remove ${i.induction_name}`} onClick={() => remove(i.induction_id)}>Remove</button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label>Induction name *
          <input name="inductionName" required value={form.inductionName} onChange={update} placeholder="e.g. Brisbane DC site induction" />
        </label>
        <div className="two-col">
          <label>Completed on<input type="date" name="completedOn" value={form.completedOn} onChange={update} /></label>
          <label>Expires on<input type="date" name="expiresOn" value={form.expiresOn} onChange={update} /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" style={{ alignSelf: 'flex-start' }}>Add induction</button>
      </form>
    </div>
  );
}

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

  return (
    <>
      <form className="card" onSubmit={handleSubmit} style={{ maxWidth: 640, gap: 12 }}>
        <h1>{p.full_name}</h1>
        <p className="muted" style={{ marginTop: -8 }}>Driving for {p.contractor_name ?? 'your contractor'}{p.regular_truck_rego ? ` · usual truck ${p.regular_truck_rego}` : ''}</p>
        <PhotoPicker name={p.full_name} />

        {days != null && days <= 30 && (
          <p className={`chip ${days < 0 ? 'off' : 'warn'}`} style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }} role="alert">
            {days < 0 ? 'Your licence has expired.' : `Your licence expires in ${days} day${days === 1 ? '' : 's'} (${niceDate(p.licence_expiry)}).`} Please renew it.
          </p>
        )}

        <h2>About you</h2>
        <label>Full name *<input name="fullName" required value={form.fullName} onChange={update} placeholder="First and last name" /></label>
        <div className="two-col">
          <label>Email<input value={p.email} disabled /></label>
          <label>Mobile<input type="tel" name="phone" value={form.phone} onChange={update} placeholder="04XX XXX XXX" /></label>
        </div>
        <label>Home address<input name="homeAddress" value={form.homeAddress} onChange={update} placeholder="Street, suburb, state, postcode" /></label>
        <label>Your ABN<input name="abn" inputMode="numeric" maxLength={14} value={form.abn} onChange={update} placeholder="11 digit ABN" /></label>

        <h2>Licence</h2>
        <div className="two-col">
          <label>Licence number<input name="licenceNumber" value={form.licenceNumber} onChange={update} placeholder="As shown on your licence" /></label>
          <label>Expiry<input type="date" name="licenceExpiry" value={form.licenceExpiry} onChange={update} /></label>
          <label>State<select name="licenceState" value={form.licenceState} onChange={update}>{STATES.map(s => <option key={s} value={s}>{s || 'Choose state'}</option>)}</select></label>
          <label>Class<select name="licenceClass" value={form.licenceClass} onChange={update}>{CLASSES.map(c => <option key={c} value={c}>{c || 'Choose class'}</option>)}</select></label>
        </div>

        <h2>Emergency contact</h2>
        <div className="two-col">
          <label>Name<input name="emergencyName" value={form.emergencyName} onChange={update} placeholder="Who should we call?" /></label>
          <label>Relationship<input name="emergencyRelationship" value={form.emergencyRelationship} onChange={update} placeholder="e.g. Partner, Brother" /></label>
        </div>
        <label>Phone<input type="tel" name="emergencyPhone" value={form.emergencyPhone} onChange={update} placeholder="04XX XXX XXX" /></label>

        <h2>Your own company (optional)</h2>
        <label>Company name<input name="ownCompanyName" value={form.ownCompanyName} onChange={update} placeholder="e.g. Mia Transport Pty Ltd" /></label>
        <div className="two-col">
          <label>ACN<input name="ownCompanyAcn" inputMode="numeric" maxLength={11} value={form.ownCompanyAcn} onChange={update} placeholder="9 digit ACN" /></label>
          <label>ABN<input name="ownCompanyAbn" inputMode="numeric" maxLength={14} value={form.ownCompanyAbn} onChange={update} placeholder="11 digit ABN" /></label>
        </div>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" name="useCompanyOnInvoice" checked={form.useCompanyOnInvoice} onChange={update} style={{ minHeight: 0, width: 20, height: 20 }} />
          Use my company on invoices
        </label>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn">{saved ? 'Saved ✓' : 'Save profile'}</button>
      </form>

      <Inductions />
    </>
  );
}
