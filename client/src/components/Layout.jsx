import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import Avatar from './Avatar.jsx';
import logo from '../assets/drivora-logo.png';

// The full menu for each role. "soon: true" would mark a page that is not ready yet (none right now).
const DRIVING = [
  { to: '/driver/shifts', label: 'My shifts', badge: 'newShifts' },
  { to: '/driver/hours', label: 'My hours' },
  { to: '/driver/availability', label: 'My availability' },
  { to: '/driver/run-sheets', label: 'Run sheets' },
  { to: '/driver/leave', label: 'Leave' },
  { to: '/driver/invoice', label: 'Invoice' },
  { to: '/driver/payments', label: 'Payments' },
  { to: '/driver/fuel', label: 'Add fuel' },
];
const TEAM = [
  { to: '/notice-board', label: 'Notice board', badge: 'newNotices' },
  { to: '/team-chat', label: 'Team chat', badge: 'unreadChat' },
];
const CONTRACTOR = [
  { to: '/contractor', label: 'Home', end: true },
  { to: '/contractor/shifts', label: 'Shifts' },
  { to: '/contractor/drivers', label: 'Drivers' },
  { to: '/contractor/trucks', label: 'Trucks' },
  { to: '/contractor/sites', label: 'Sites' },
  { to: '/contractor/leave', label: 'Leave requests', badge: 'pendingLeave', badgeWord: 'waiting' },
  { to: '/contractor/payments', label: 'Payments', badge: 'unpaidInvoices', badgeWord: 'unpaid' },
  { to: '/contractor/run-sheets', label: 'Run sheets' },
  { to: '/contractor/fuel', label: 'Add fuel' },
];

function menuFor(user) {
  if (user.role === 'admin') return [{ to: '/admin/contractors', label: 'Contractors' }];
  if (user.role === 'driver') return [...DRIVING, ...TEAM];
  const items = [...CONTRACTOR, ...TEAM];
  return user.driverId ? [...items, { heading: 'My driving' }, ...DRIVING.filter(i => !['Payments', 'Add fuel'].includes(i.label)).map(i => i.label === 'Run sheets' ? { ...i, label: 'My run sheets' } : i)] : items;
}

// The words under the name in the menu
export function roleLabel(user) {
  if (user.role === 'contractor') return user.driverId ? 'Contractor / Owner driver' : 'Contractor';
  return user.role === 'driver' ? 'Driver' : 'Admin';
}

// Where the photo in the top bar takes you
export function profilePath(user) {
  if (user?.role === 'contractor') return '/contractor/profile';
  if (user?.role === 'driver') return '/driver/profile';
  return null; // the admin has no profile page
}

export default function Layout() {
  const { user, photo, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState({ newShifts: 0, pendingLeave: 0 });

  // Numbers for the menu badges: new shifts (drivers), leave waiting and unpaid invoices (contractors),
  // and new notices and chat messages (everyone in a team).
  // Checked again on every page change, and pages can ask for a refresh.
  const driverId = user?.driverId;
  const isContractor = user?.role === 'contractor';
  const inTeam = Boolean(user?.contractorId) && user?.role !== 'admin';
  const refreshCounts = useCallback(() => {
    if (driverId) api('/me/notifications').then(r => setCounts(c => ({ ...c, ...r }))).catch(() => {});
    if (inTeam) api('/chat/unread').then(r => setCounts(c => ({ ...c, ...r }))).catch(() => {});
    if (isContractor) {
      api('/leave/team/count').then(r => setCounts(c => ({ ...c, ...r }))).catch(() => {});
      api('/invoices/team/count').then(r => setCounts(c => ({ ...c, ...r }))).catch(() => {});
    }
  }, [driverId, isContractor, inTeam]);
  useEffect(refreshCounts, [refreshCounts, location.pathname]);

  async function handleLogout() {
    const wasAdmin = user?.role === 'admin';
    await logout();
    navigate(wasAdmin ? '/admin-login' : '/login', { replace: true });
  }

  if (!user) return null; // signed out: nothing to show (the guard sends you to /login)

  const toProfile = profilePath(user);
  const close = () => setOpen(false);
  const anyNew = counts.newShifts > 0 || counts.pendingLeave > 0;

  return (
    <div className="shell">
      {/* Side menu: a drawer on phones, always visible on laptops (see .shell in index.css) */}
      <nav className={`side ${open ? 'open' : ''}`} aria-label="Main menu">
        <div className="row" style={{ padding: '0 6px' }}>
          <img src={logo} alt="Drivora" className="logo" style={{ width: 140 }} />
          <button className="icon-btn hide-wide" aria-label="Close menu" onClick={close}>✕</button>
        </div>
        {/* Name on top, role underneath */}
        <div className="side-user">
          <b className="side-user-name" title={user.name}>{user.name}</b>
          <span className="side-user-role">{roleLabel(user)}</span>
        </div>

        {menuFor(user).map((item, i) => item.heading
          ? <p key={i} className="side-heading">{item.heading}</p>
          : (
            <NavLink key={item.to} to={item.to} end={item.end} onClick={close}>
              {item.label}
              {item.soon && <span className="soon">Preview</span>}
              {item.badge && counts[item.badge] > 0 && <span className="badge">{counts[item.badge]} {item.badgeWord ?? 'new'}</span>}
            </NavLink>
          )
        )}
        <div className="side-spacer" />
        {user.role !== 'admin' && <NavLink to="/help" onClick={close}>Help</NavLink>}
        <NavLink to="/change-password" onClick={close}>Change password</NavLink>
        <button className="side-logout" onClick={handleLogout}>Sign out</button>
        <p style={{ color: '#94A3B8', fontSize: 11, padding: '8px 14px 0' }}>Designed by Harinder Kaur</p>
      </nav>
      {open && <div className="backdrop hide-wide" onClick={close} />}

      <div className="content">
        <header className="topbar">
          <span className="topbar-left">
            <button className="icon-btn hide-wide" aria-label={anyNew ? 'Open menu (something new)' : 'Open menu'} onClick={() => setOpen(true)}>
              ☰{anyNew && <span className="dot" />}
            </button>
          </span>
          <span className="topbar-title">Drivora</span>
          <span className="topbar-right">
            {toProfile
              ? <Link to={toProfile} className="topbar-me" aria-label="My profile" title="My profile"><Avatar photo={photo} name={user.name} size={36} /></Link>
              : <Avatar photo={photo} name={user.name} size={36} />}
          </span>
        </header>
        <main className="page">
          <Outlet context={{ refreshCounts }} />
        </main>
      </div>
    </div>
  );
}
