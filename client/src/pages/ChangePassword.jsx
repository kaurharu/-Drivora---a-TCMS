import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { homePath } from '../auth/ProtectedRoute.jsx';
import PasswordInput from '../components/PasswordInput.jsx';

export default function ChangePassword() {
  const { user, loading, changePassword } = useAuth();
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;

  // Live checklist, so the user sees the rules before pressing Save
  const rules = [
    { ok: next.length >= 8, text: 'At least 8 characters' },
    { ok: /[A-Za-z]/.test(next) && /[0-9]/.test(next), text: 'At least one letter and one number' },
    { ok: next.length > 0 && next !== current, text: 'Different from your current password' },
    { ok: next.length > 0 && next === confirm, text: 'Both new passwords match' },
  ];
  const allOk = rules.every(r => r.ok);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!allOk) return;
    setError('');
    setBusy(true);
    try {
      const me = await changePassword(current, next);
      navigate(homePath(me), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen light">
      <form className="card" onSubmit={handleSubmit} style={{ gap: 12 }}>
        <h1>Set a new password</h1>
        {user.mustChangePassword && (
          <p className="chip info" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }}>
            This is your first login. Choose your own password before you continue.
          </p>
        )}
        <label>{user.mustChangePassword ? 'Temporary password' : 'Current password'}
          <PasswordInput autoComplete="current-password" required value={current} onChange={e => setCurrent(e.target.value)}
            placeholder={user.mustChangePassword ? 'The password you were given' : 'Your current password'} />
        </label>
        <label>New password
          <PasswordInput autoComplete="new-password" required value={next} onChange={e => setNext(e.target.value)}
            placeholder="At least 8 characters" />
        </label>
        <label>Confirm new password
          <PasswordInput autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)}
            placeholder="Type it again" />
        </label>

        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
          {rules.map(r => (
            <li key={r.text} style={{ color: r.ok ? '#166534' : 'var(--muted)' }}>{r.ok ? '✓ ' : ''}{r.text}</li>
          ))}
        </ul>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={!allOk || busy}>{busy ? 'Saving…' : 'Save and continue'}</button>
        {!user.mustChangePassword && (
          <button type="button" className="ghost" onClick={() => navigate(-1)}>Cancel</button>
        )}
      </form>
    </div>
  );
}
