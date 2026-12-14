import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

// Where each role lands after signing in
export function homePath(user) {
  if (!user) return '/login';
  if (user.role === 'admin') return '/admin/contractors';
  if (user.role === 'contractor') return '/contractor';
  return '/driver/shifts';
}

// The security guard for pages: logged in? right role? password changed?
export default function ProtectedRoute({ roles, needsDriver = false, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <p className="page muted">Loading…</p>;
  if (!user) {
    // Someone opening an admin page while signed out goes to the admin sign-in page
    const adminArea = location.pathname.startsWith('/admin');
    return <Navigate to={adminArea ? '/admin-login' : '/login'} replace state={{ from: location.pathname }} />;
  }
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homePath(user)} replace />;
  if (needsDriver && !user.driverId) return <Navigate to={homePath(user)} replace />;
  return children;
}