import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';

const EMPTY = { companyName: '', tradingName: '', abn: '', acn: '', gstRegistered: false, fullName: '', email: '', phone: '' };

export default function AdminNewContractor() {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null); // { email, tempPassword } after saving

  // One change handler for every field: uses the input's "name" to know which field
  function update(e) {
    const { name, value, type, checked } = e.target;
    setForm(f => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(''); setErrors({}); setBusy(true);
    try {
      const r = await api('/admin/contractors', { method: 'POST', body: form });
      setCreated({ ...r, company: form.companyName });
    } catch (err) {
      setError(err.message);
      setErrors(err.errors ?? {});
    } finally {
      setBusy(false);
    }
  }

  // ---- After saving: show the login details once ----
  if (created) {
    const details = `Drivora sign-in (Contractor)\nEmail: ${created.email}\nTemporary password: ${created.tempPassword}`;
    return (
      <div className="card" style={{ maxWidth: 560 }}>
        <span className="chip ok" style={{ alignSelf: 'flex-start' }}>Created</span>
        <h1>{created.company}</h1>
        <p>Email: <b>{created.email}</b></p>
        <p>Temporary password: <b style={{ fontFamily: 'monospace', fontSize: 16 }}>{created.tempPassword}</b></p>
        <p className="muted">This password is shown only once. They must change it at first login.</p>
        <button className="ghost" onClick={() => navigator.clipboard?.writeText(details)}>Copy login details</button>
        <Link to="/admin/contractors" className="btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>Back to contractors</Link>
      </div>
    );
  }

  // Small helper: shows the server's message under a field, if there is one
  const fieldError = (name) => errors[name] && <span className="error">Please check this field</span>;

  return (
    <form className="card" onSubmit={handleSubmit} style={{ maxWidth: 560, gap: 12 }}>
      <div className="row">
        <h1>New contractor</h1>
        <Link to="/admin/contractors" className="ghost quick">Cancel</Link>
      </div>

      <h2>Company</h2>
      <label>Company name *<input name="companyName" required value={form.companyName} onChange={update} />{fieldError('companyName')}</label>
      <label>Trading name<input name="tradingName" value={form.tradingName} onChange={update} /></label>
      <div className="two-col">
        <label>ABN * (11 digits)<input name="abn" inputMode="numeric" required value={form.abn} onChange={update} />{fieldError('abn')}</label>
        <label>ACN (9 digits)<input name="acn" inputMode="numeric" value={form.acn} onChange={update} />{fieldError('acn')}</label>
      </div>
      <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <input type="checkbox" name="gstRegistered" checked={form.gstRegistered} onChange={update} style={{ minHeight: 0, width: 20, height: 20 }} />
        Registered for GST
      </label>

      <h2>Main contact (login)</h2>
      <label>Full name *<input name="fullName" required value={form.fullName} onChange={update} />{fieldError('fullName')}</label>
      <label>Email (used to sign in) *<input type="email" name="email" required value={form.email} onChange={update} />{fieldError('email')}</label>
      <label>Phone<input type="tel" name="phone" value={form.phone} onChange={update} /></label>

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create contractor'}</button>
    </form>
  );
}
