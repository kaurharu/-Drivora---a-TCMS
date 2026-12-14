import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import logo from '../assets/drivora-logo.png';
import { useAuth } from '../auth/AuthContext.jsx';

// Menu links for each role. Contractors who also drive get a "My driving" section.
function menuFor(user) {
  if (user.role === 'admin') {
    return [{ to: '/admin/contractors', label: 'Contractors' }];
  }
  const driving = [
    { to: '/driver/shifts', label: 'My shifts' },
    { to: '/driver/hours', label: 'My hours' },
    { to: '/driver/availability', label: 'My availability' },
    { to: '/driver/invoice', label: 'Invoice' },
    { to: '/driver/profile', label: 'My driver profile' },
  ];
  if (user.role === 'driver') return driving;
  const items = [
    { to: '/contractor', label: 'Home', end: true },
    { to: '/contractor/shifts', label: 'Shifts' },
    { to: '/contractor/drivers', label: 'Drivers' },
    { to: '/contractor/trucks', label: 'Trucks' },
    { to: '/contractor/sites', label: 'Sites' },
    { to: '/contractor/profile', label: 'Company profile' },
  ];
  return user.driverId ? [...items, { heading: 'My driving' }, ...driving] : items;
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  async function handleLogout() {
    const wasAdmin = user?.role === 'admin';
    await logout();
    navigate(wasAdmin ? '/admin-login' : '/login', { replace: true });
  }

  if (!user) return null; // signed out: nothing to show (the guard sends you to /login)

  const roleLabel = user.role[0].toUpperCase() + user.role.slice(1);

  return (
    <div className="shell">
      {/* Side menu: a drawer on phones, always visible on laptops (see .shell in index.css) */}
      <nav className={`side ${open ? 'open' : ''}`} aria-label="Main menu">
        <div className="row" style={{ padding: '0 6px 12px' }}>
          <div>
            <img src={logo} alt="Drivora" className="logo" style={{ width: 150 }} />
            <p style={{ color: '#CBD5E1', fontSize: 13, marginTop: 6 }}>{user.name}</p>
          </div>
          <button className="icon-btn hide-wide" aria-label="Close menu" onClick={() => setOpen(false)}>✕</button>
        </div>
        {menuFor(user).map((item, i) => item.heading
          ? <p key={i} className="side-heading">{item.heading}</p>
          : <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setOpen(false)}>{item.label}</NavLink>
        )}
        <div style={{ flex: 1 }} />
        <NavLink to="/change-password" onClick={() => setOpen(false)}>Change password</NavLink>
        <button className="side-logout" onClick={handleLogout}>Sign out</button>
        <p style={{ color: '#94A3B8', fontSize: 11, padding: '8px 14px 0' }}>Designed by Harinder Kaur</p>
      </nav>
      {open && <div className="backdrop hide-wide" onClick={() => setOpen(false)} />}

      <div className="content">
        <header className="topbar">
          <button className="icon-btn hide-wide" aria-label="Open menu" onClick={() => setOpen(true)}>☰</button>
          <span>Drivora</span>
          <span className="role-pill">{roleLabel}</span>
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
