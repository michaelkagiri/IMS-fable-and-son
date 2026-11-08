import { useEffect } from 'react';
import { Navigate, NavLink, Outlet, useNavigate } from 'react-router';
import { api, auth } from '../api.js';
import { useLoad } from '../lib/hooks.js';

const links = [
  ['/admin', 'Overview', true],
  ['/admin/payments', 'Payments'],
  ['/admin/sessions', 'Live users'],
  ['/admin/packages', 'Packages'],
  ['/admin/vouchers', 'Vouchers'],
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const signedIn = Boolean(auth.get());
  const { data: me } = useLoad(() => (signedIn ? api.me() : Promise.resolve(null)), [signedIn]);

  useEffect(() => {
    const onLogout = () => navigate('/admin/login', { replace: true });
    window.addEventListener('ims:logout', onLogout);
    return () => window.removeEventListener('ims:logout', onLogout);
  }, [navigate]);

  if (!signedIn) return <Navigate to="/admin/login" replace />;

  const signOut = () => {
    auth.clear();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <span className="sidebar-title">Hotspot admin</span>
        <nav className="nav" aria-label="Main">
          {links.map(([to, label, end]) => (
            <NavLink key={to} to={to} end={end} className="nav-link">
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          {me && <span className="muted">{me.email}</span>}
          <button type="button" className="link-btn" onClick={signOut}>Sign out</button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
