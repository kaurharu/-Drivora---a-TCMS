import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';

export default function Drivers() {
  const [drivers, setDrivers] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/drivers')
      .then(setDrivers)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <div className="row">
        <h1>Drivers</h1>
        <Link to="/contractor/drivers/new" className="btn" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>+ Add driver</Link>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {loading ? <p className="muted">Loading…</p> : drivers.length === 0 ? (
        <div className="card"><p className="muted">No drivers yet. Add your first driver.</p></div>
      ) : (
        <div className="grid">
          {drivers.map(d => (
            <Link key={d.driver_id} to={`/contractor/drivers/${d.driver_id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="row">
                <h2>{d.full_name}{d.is_owner_driver ? ' (you)' : ''}</h2>
                <span className={`chip ${d.driver_status === 'active' ? 'ok' : 'off'}`}>{d.driver_status === 'active' ? 'Active' : 'Inactive'}</span>
              </div>
              <p className="muted">{d.phone || d.email}</p>
              <p className="muted">
                {d.regular_truck_rego ? `Usual truck ${d.regular_truck_rego}` : 'No usual truck'}
                {d.licence_class ? ` · Licence ${d.licence_class}` : ''}
              </p>
              {!d.last_login && !d.is_owner_driver && <span className="chip warn" style={{ alignSelf: 'flex-start' }}>Hasn't signed in yet</span>}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
