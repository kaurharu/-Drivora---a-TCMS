import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

export default function AdminContractors() {
  const [contractors, setContractors] = useState([]);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null); // { company, email, tempPassword } after a reset

  // Load the list again whenever the filter changes
  useEffect(() => {
    setLoading(true);
    api(`/admin/contractors${status ? `?status=${status}` : ''}`)
      .then(setContractors)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [status]);

  async function toggleStatus(c) {
    const next = c.account_status === 'active' ? 'inactive' : 'active';
    try {
      await api(`/admin/contractors/${c.contractor_id}/status`, { method: 'PATCH', body: { status: next } });
      // Update just that one card, no need to reload the whole list
      setContractors(list => list
        .map(x => x.contractor_id === c.contractor_id ? { ...x, account_status: next } : x)
        .filter(x => !status || x.account_status === status));
    } catch (err) {
      setError(err.message);
    }
  }

  async function resetPassword(c) {
    try {
      const r = await api(`/admin/contractors/${c.contractor_id}/reset-password`, { method: 'POST' });
      setNotice({ company: c.company_name, email: r.email, tempPassword: r.tempPassword });
    } catch (err) {
      setError(err.message);
    }
  }

  // Search by company name or ABN, right here in the browser
  const q = search.trim().toLowerCase().replace(/\s/g, '');
  const shown = (contractors ?? []).filter(c =>
    !q || c.company_name.toLowerCase().replace(/\s/g, '').includes(q) || c.abn.includes(q));

  return (
    <>
      <div className="row">
        <h1>Contractors</h1>
        <Link to="/admin/contractors/new" className="btn" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>+ New</Link>
      </div>

      <input type="search" placeholder="Search by name or ABN" aria-label="Search by name or ABN"
        value={search} onChange={e => setSearch(e.target.value)} />

      <div className="segmented" style={{ maxWidth: 360 }} role="radiogroup" aria-label="Filter by status">
        {FILTERS.map(f => (
          <button key={f.value} type="button" role="radio" aria-checked={status === f.value}
            className={status === f.value ? 'on' : ''} onClick={() => setStatus(f.value)}>{f.label}</button>
        ))}
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      {notice && (
        <div className="card" style={{ borderColor: '#93C5FD', background: '#EFF6FF' }} role="status">
          <h2>New temporary password for {notice.company}</h2>
          <p>Email: <b>{notice.email}</b></p>
          <p>Temporary password: <b style={{ fontFamily: 'monospace', fontSize: 16 }}>{notice.tempPassword}</b></p>
          <p className="muted">This is shown only once. They'll choose their own password when they sign in.</p>
          <div className="row" style={{ justifyContent: 'flex-start' }}>
            <button className="ghost" onClick={() => navigator.clipboard?.writeText(`Email: ${notice.email}\nTemporary password: ${notice.tempPassword}`)}>Copy login details</button>
            <button className="ghost" onClick={() => setNotice(null)}>Done</button>
          </div>
        </div>
      )}

      {loading ? <p className="muted">Loading…</p> : shown.length === 0 ? (
        <div className="card"><p className="muted">No contractors found.</p></div>
      ) : (
        <div className="grid">
          {shown.map(c => (
            <div className="card" key={c.contractor_id}>
              <div className="row">
                <h2>{c.company_name}</h2>
                <span className={`chip ${c.account_status === 'active' ? 'ok' : 'off'}`}>
                  {c.account_status === 'active' ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="muted">ABN {c.abn.replace(/(\d{2})(\d{3})(\d{3})(\d{3})/, '$1 $2 $3 $4')} · {c.full_name}</p>
              <p className="muted">{c.email}{c.phone ? ` · ${c.phone}` : ''}</p>
              <p className="muted">Last sign-in: {c.last_login ? new Date(c.last_login).toLocaleString('en-AU') : 'never'}</p>
              <div className="row" style={{ justifyContent: 'flex-start' }}>
                <button className="ghost" onClick={() => resetPassword(c)}>Reset password</button>
                <button className="ghost" onClick={() => toggleStatus(c)}>
                  {c.account_status === 'active' ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
