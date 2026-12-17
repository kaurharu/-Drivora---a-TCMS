import { useAuth } from '../auth/AuthContext.jsx';

// The user manual, shown inside the app (the menu and top bar stay in place).
// Drivers see only the driver parts. Contractors see everything.
export default function Help() {
  const { user } = useAuth();
  if (!user) return null;
  const role = user.role === 'driver' ? 'driver' : 'contractor';
  return (
    <div className="help-page">
      <iframe
        title="Drivora help"
        src={`/manual/index.html?role=${role}`}
        className="help-frame"
      />
    </div>
  );
}
