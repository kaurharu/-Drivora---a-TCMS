import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import logo from '../assets/drivora-logo.png';
import { useAuth } from '../auth/AuthContext.jsx';
import { homePath } from '../auth/ProtectedRoute.jsx';

// Only drivers and contractors choose here. The admin signs in at /admin-login,
// a page that isn't linked from anywhere in the app.
const ROLES = [
  { value: 'driver', label: 'Driver' },
  { value: 'contractor', label: 'Contractor' },
];

export default function Login({ admin = false }) {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState(admin ? 'admin' : 'driver');
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Already signed in? Go straight to your home page
  if (user && !user.mustChangePassword) return <Navigate to={homePath(user)} replace />;

  async function handleSubmit(e) {
    e.preventDefault(); // stop the browser reloading the page
    setError('');
    setBusy(true);
    try {
      const me = await login(email, password, role);
      navigate(me.mustChangePassword ? '/change-password' : homePath(me), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <img src={logo} alt="Drivora" className="logo" style={{ width: 220, margin: '0 auto' }} />
      <form className="card" onSubmit={handleSubmit} style={{ gap: 12 }}>
        <h1>Sign in</h1>

        {admin ? (
          <p className="muted">Administrator sign-in</p>
        ) : (
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)', marginBottom: 5 }}>Sign in as</p>
            <div className="segmented" role="radiogroup" aria-label="Sign in as">
              {ROLES.map(r => (
                <button key={r.value} type="button" role="radio" aria-checked={role === r.value}
                  className={role === r.value ? 'on' : ''} onClick={() => setRole(r.value)}>
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <label>Email
          <input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label>Password
          <div className="password-field">
            <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required
              value={password} onChange={e => setPassword(e.target.value)} />
            <button type="button" className="show-btn" onClick={() => setShowPassword(s => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </label>

        {error && <p className="error" role="alert">{error}</p>}

        <button className="btn" disabled={busy}>
          {busy ? 'Signing in…' : admin ? 'Sign in' : `Sign in as ${ROLES.find(r => r.value === role).label}`}
        </button>
        {!admin && <p className="muted">Forgot your password? Ask your admin (contractors) or your contractor (drivers) to reset it.</p>}
      </form>
      <p style={{ color: '#94A3B8', fontSize: 11, textAlign: 'center' }}>Designed by Harinder Kaur</p>
    </div>
  );
}
