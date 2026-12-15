import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import Avatar from './Avatar.jsx';
import logo from '../assets/drivora-logo.png';

// The full menu for each role. "soon: true" marks pages planned for a later version.
const DRIVING = [
  { to: '/driver/shifts', label: 'My shifts' },
  { to: '/driver/hours', label: 'My hours' },
  { to: '/driver/availability', label: 'My availability' },
  { to: '/driver/run-sheets', label: 'Run sheets', soon: true },
  { to: '/driver/leave', label: 'Leave', soon: true },
  { to: '/driver/invoice', label: 'Invoice' },
  { to: '/driver/payments', label: 'Payments', soon: true },
  { to: '/driver/fuel', label: 'Add fuel', soon: true },
];
const TEAM = [
  { to: '/notice-board', label: 'Notice board', soon: true },
  { to: '/team-chat', label: 'Team chat', soon: true },
];
const CONTRACTOR = [
  { to: '/contractor', label: 'Home', end: true },
  { to: '/contractor/shifts', label: 'Shifts' },
  { to: '/contractor/drivers', label: 'Drivers' },
  { to: '/contractor/trucks', label: 'Trucks' },
  { to: '/contractor/sites', label: 'Sites' },
  { to: '/contractor/payments', label: 'Payments', soon: true },
  { to: '/contractor/fuel', label: 'Add fuel', soon: true },
];

function menuFor(user) {
  if (user.role === 'admin') return [{ to: '/admin/contractors', label: 'Contractors' }];
  if (user.role === 'driver') return [...DRIVING, ...TEAM];
  const items = [...CONTRACTOR, ...TEAM];
  return user.driverId ? [...items, { heading: 'My driving' }, ...DRIVING.filter(i => !['Payments', 'Add fuel'].includes(i.label))] : items;
}

// Where the name at the top of the menu takes you
export function profilePath(user) {
  if (user?.role === 'contractor') return '/contractor/profile';
  if (user?.role === 'driver') return '/driver/profile';
  return null; // the admin has no profile page
}

export default function Layout() {
  const { user, photo, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  async function handleLogout() {
    const wasAdmin = user?.role === 'admin';
    await logout();
    navigate(wasAdmin ? '/admin-login' : '/login', { replace: true });
  }

  if (!user) return null; // signed out: nothing to show (the guard sends you to /login)

  const roleLabel = user.role[0].toUpperCase() + user.role.slice(1);
  const toProfile = profilePath(user);
  const close = () => setOpen(false);

  const me = (
    <>
      <Avatar photo={photo} name={user.name} size={44} />
      <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <b className="side-name">{user.name}</b>
        <span className="side-role">{roleLabel}{toProfile ? ' · View profile' : ''}</span>
      </span>
    </>
  );

  return (
    <div className="shell">
      {/* Side menu: a drawer on phones, always visible on laptops (see .shell in index.css) */}
      <nav className={`side ${open ? 'open' : ''}`} aria-label="Main menu">
        <div className="row" style={{ padding: '0 6px 8px' }}>
          <img src={logo} alt="Drivora" className="logo" style={{ width: 140 }} />
          <button className="icon-btn hide-wide" aria-label="Close menu" onClick={close}>✕</button>
        </div>
        {toProfile
          ? <Link to={toProfile} className="side-me" onClick={close}>{me}</Link>
          : <div className="side-me">{me}</div>}

        {menuFor(user).map((item, i) => item.heading
          ? <p key={i} className="side-heading">{item.heading}</p>
          : (
            <NavLink key={item.to} to={item.to} end={item.end} onClick={close}>
              {item.label}{item.soon && <span className="soon">Soon</span>}
            </NavLink>
          )
        )}
        <div style={{ flex: 1, minHeight: 12 }} />
        <NavLink to="/change-password" onClick={close}>Change password</NavLink>
        <button className="side-logout" onClick={handleLogout}>Sign out</button>
        <p style={{ color: '#94A3B8', fontSize: 11, padding: '8px 14px 0' }}>Designed by Harinder Kaur</p>
      </nav>
      {open && <div className="backdrop hide-wide" onClick={close} />}

      <div className="content">
        <header className="topbar">
          <button className="icon-btn hide-wide" aria-label="Open menu" onClick={() => setOpen(true)}>☰</button>
          <span>Drivora</span>
          {toProfile
            ? <Link to={toProfile} className="role-pill" aria-label="My profile">{roleLabel}</Link>
            : <span className="role-pill">{roleLabel}</span>}
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
