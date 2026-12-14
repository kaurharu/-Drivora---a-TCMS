import { useEffect, useState } from 'react';
import { api } from '../../api.js';

export default function Sites() {
  const [sites, setSites] = useState([]);
  const [siteName, setSiteName] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/sites')
      .then(setSites)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function addSite(e) {
    e.preventDefault();
    setError('');
    try {
      const site = await api('/sites', { method: 'POST', body: { siteName, siteAddress } });
      setSites(list => [...list, site].sort((a, b) => a.site_name.localeCompare(b.site_name)));
      setSiteName(''); setSiteAddress('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggle(site) {
    const status = site.status === 'active' ? 'inactive' : 'active';
    try {
      const updated = await api(`/sites/${site.site_id}`, { method: 'PATCH', body: { status } });
      setSites(list => list.map(s => s.site_id === updated.site_id ? updated : s));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <h1>Sites</h1>
      <p className="muted">The places your drivers report to. New shifts pick from your active sites.</p>

      <form className="card" onSubmit={addSite} style={{ gap: 12, maxWidth: 560 }}>
        <h2>Add a site</h2>
        <label>Site name *<input required value={siteName} onChange={e => setSiteName(e.target.value)} placeholder="e.g. Brisbane DC, Richlands" /></label>
        <label>Address<input value={siteAddress} onChange={e => setSiteAddress(e.target.value)} /></label>
        <button className="btn">Add site</button>
      </form>

      {error && <p className="error" role="alert">{error}</p>}

      {loading ? <p className="muted">Loading…</p> : sites.length === 0 ? (
        <div className="card"><p className="muted">No sites yet. Add your first one above.</p></div>
      ) : (
        <div className="grid">
          {sites.map(s => (
            <div className="card" key={s.site_id}>
              <div className="row">
                <h2>{s.site_name}</h2>
                <span className={`chip ${s.status === 'active' ? 'ok' : 'off'}`}>{s.status === 'active' ? 'Active' : 'Inactive'}</span>
              </div>
              {s.site_address && <p className="muted">{s.site_address}</p>}
              <button className="ghost" style={{ alignSelf: 'flex-start' }} onClick={() => toggle(s)}>
                {s.status === 'active' ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
