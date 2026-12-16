import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { authApi } from '../api/client';

export function AdminLayout() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    if (!token) {
      navigate('/login');
      return;
    }
    authApi.me()
      .then(data => setAdmin(data.admin))
      .catch(() => {
        localStorage.removeItem('admin_token');
        navigate('/login');
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  if (loading) {
    return (
      <div className="page" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div className="spinner" style={{ width: 32, height: 32 }} />
      </div>
    );
  }

  if (!admin) return null;

  const handleLogout = () => {
    localStorage.removeItem('admin_token');
    navigate('/login');
  };

  const navItems = [
    { path: '/admin', label: 'Overview', icon: '📊' },
    { path: '/admin/payments', label: 'Payments', icon: '💳' },
    { path: '/admin/users', label: 'Live Users', icon: '👥' },
    { path: '/admin/packages', label: 'Packages', icon: '📦' },
    { path: '/admin/vouchers', label: 'Vouchers', icon: '🎫' },
    { path: '/admin/router', label: 'Router', icon: '🔧' },
  ];

  return (
    <div className="page" style={{ minHeight: '100vh' }}>
      <header className="page-header" style={{ position: 'sticky', top: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h1 className="page-title" style={{ margin: 0, fontSize: '1.25rem' }}>Internet Mgmt</h1>
          <nav style={{ display: 'flex', gap: 4 }}>
            {navItems.map(item => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}
                style={{ padding: '8px 16px', fontSize: '0.8125rem' }}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span className="text-muted" style={{ fontSize: '0.8125rem' }}>{admin.name} ({admin.role})</span>
          <button onClick={handleLogout} className="btn btn-ghost btn-sm">Logout</button>
        </div>
      </header>
      <main className="page-content" style={{ flex: 1, width: '100%' }}>
        <Outlet />
      </main>
    </div>
  );
}

export function PortalLayout({ children }) {
  return (
    <div className="page" style={{ minHeight: '100vh' }}>
      <header className="page-header" style={{ textAlign: 'center' }}>
        <h1 className="page-title" style={{ margin: 0 }}>Internet Access</h1>
        <p className="page-subtitle">Choose a plan and get connected</p>
      </header>
      <main className="page-content" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 16px' }}>
        <div style={{ width: '100%', maxWidth: '480px' }}>
          {children}
        </div>
      </main>
      <footer style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.75rem', borderTop: '1px solid var(--border)' }}>
        Powered by Internet Management System
      </footer>
    </div>
  );
}

export function LoginLayout({ children }) {
  return (
    <div className="page" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px' }}>
      <div style={{ width: '100%', maxWidth: '400px' }}>
        <div className="card" style={{ padding: '32px' }}>
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: 4 }}>Admin Login</h1>
            <p className="text-muted">Enter your credentials</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}