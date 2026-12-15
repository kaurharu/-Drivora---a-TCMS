import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import PhotoPicker from '../../components/PhotoPicker.jsx';

export default function Profile() {
  const { user, logout } = useAuth();
  const [form, setForm] = useState(null);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [driveMsg, setDriveMsg] = useState('');

  // Turn the server's snake_case row into the camelCase form the server expects back
  function fill(p) {
    setProfile(p);
    setForm({
      companyName: p.company_name ?? '', tradingName: p.trading_name ?? '', acn: p.acn ?? '',
      gstRegistered: !!p.gst_registered, businessAddress: p.business_address ?? '',
      fullName: p.full_name ?? '', phone: p.phone ?? '',
    });
  }

  useEffect(() => { api('/contractor/profile').then(fill).catch(err => setError(err.message)); }, []);

  function update(e) {
    const { name, value, type, checked } = e.target;
    setSaved(false);
    setForm(f => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      fill(await api('/contractor/profile', { method: 'PATCH', body: form }));
      setSaved(true);
    } catch (err) {
      setError(err.message);
    }
  }

  async function iAlsoDrive() {
    try {
      const r = await api('/contractor/owner-driver', { method: 'POST' });
      setDriveMsg(r.message);
      setProfile(p => ({ ...p, own_driver_id: r.driverId }));
    } catch (err) {
      setDriveMsg(err.message);
    }
  }

  if (!form) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;

  return (
    <>
      <form className="card" onSubmit={handleSubmit} style={{ maxWidth: 640, gap: 12 }}>
        <h1>My profile</h1>
        <PhotoPicker kind="logo" name={form.tradingName || form.companyName || profile.company_name} />

        <h2>Company</h2>
        <label>Company name *<input name="companyName" required value={form.companyName} onChange={update} placeholder="e.g. Swift Haulage Pty Ltd" /></label>
        <label>Trading name<input name="tradingName" value={form.tradingName} onChange={update} placeholder="The name customers know you by" /></label>
        <div className="two-col">
          <label>ABN<input value={profile.abn ?? ''} disabled placeholder="11 digit ABN" /><span className="muted" style={{ fontWeight: 400 }}>Ask the admin to change</span></label>
          <label>ACN<input name="acn" inputMode="numeric" maxLength={11} value={form.acn} onChange={update} placeholder="9 digit ACN" /></label>
        </div>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" name="gstRegistered" checked={form.gstRegistered} onChange={update} style={{ minHeight: 0, width: 20, height: 20 }} />
          Registered for GST
        </label>
        <label>Business address<input name="businessAddress" value={form.businessAddress} onChange={update} placeholder="Street, suburb, state, postcode" /></label>

        <h2>You</h2>
        <label>Full name *<input name="fullName" required value={form.fullName} onChange={update} placeholder="First and last name" /></label>
        <div className="two-col">
          <label>Email<input value={profile.email} disabled /></label>
          <label>Phone<input type="tel" name="phone" value={form.phone} onChange={update} placeholder="04XX XXX XXX" /></label>
        </div>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn">{saved ? 'Saved ✓' : 'Save changes'}</button>
      </form>

      <div className="card" style={{ maxWidth: 640 }}>
        <h2>Do you drive too?</h2>
        {profile.own_driver_id ? (
          user?.driverId ? (
            <>
              <p>You're set up as a driver.</p>
              <div className="btn-row">
                <Link to="/driver/profile" className="ghost quick">My driver profile</Link>
                <Link to="/driver/hours" className="ghost quick">My hours</Link>
                <Link to="/driver/shifts" className="ghost quick">My shifts</Link>
              </div>
            </>
          ) : (
            <>
              <p>{driveMsg || "You're set up as a driver."} Sign in again to see your driving pages.</p>
              <button className="ghost" style={{ alignSelf: 'flex-start' }} onClick={logout}>Sign out now</button>
            </>
          )
        ) : (
          <>
            <p className="muted">Turn this on to put yourself on shifts and record your own hours.</p>
            <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={iAlsoDrive}>Yes, I also drive</button>
            {driveMsg && <p className="error">{driveMsg}</p>}
          </>
        )}
      </div>
    </>
  );
}
