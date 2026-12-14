import logo from './assets/drivora-logo.png';
import { useAuth } from './auth/AuthContext.jsx';

// Temporary home page: the real pages come in the next step
export default function App() {
  const { user, loading } = useAuth();
  return (
    <div style={{ minHeight: '100vh', background: 'var(--navy)', display: 'grid', placeItems: 'center' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, color: '#fff' }}>
        <img src={logo} alt="Drivora" className="logo" style={{ width: 240 }} />
        <p>{loading ? 'Checking…' : user ? `Signed in as ${user.name}` : 'Not signed in'}</p>
      </div>
    </div>
  );
}
