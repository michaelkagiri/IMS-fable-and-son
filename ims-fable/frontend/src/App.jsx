import { Routes, Route, Navigate } from 'react-router-dom';
import { AdminLayout } from './components/Layout';
import { PortalLayout } from './components/Layout';
import { AdminLogin } from './pages/admin/AdminLogin';
import { AdminChangePassword } from './pages/admin/AdminChangePassword';
import { AdminOverview } from './pages/admin/AdminOverview';
import { AdminPayments } from './pages/admin/AdminPayments';
import { AdminUsers } from './pages/admin/AdminUsers';
import { AdminPackages } from './pages/admin/AdminPackages';
import { AdminVouchers } from './pages/admin/AdminVouchers';
import { AdminRouter } from './pages/admin/AdminRouter';
import { PortalHome } from './pages/portal/PortalHome';
import { PortalSuccess } from './pages/portal/PortalSuccess';
import { PortalPending } from './pages/portal/PortalPending';

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('admin_token');
  return token ? children : <Navigate to="/login" replace />;
}

function PortalRoute({ children }) {
  return <PortalLayout>{children}</PortalLayout>;
}

export default function App() {
  return (
    <Routes>
      {/* Public portal routes */}
      <Route path="/" element={<PortalRoute><PortalHome /></PortalRoute>} />
      <Route path="/success" element={<PortalRoute><PortalSuccess /></PortalRoute>} />
      <Route path="/pending" element={<PortalRoute><PortalPending /></PortalRoute>} />

      {/* Admin auth */}
      <Route path="/login" element={<AdminLogin />} />
      <Route path="/change-password" element={<ProtectedRoute><AdminChangePassword /></ProtectedRoute>} />

      {/* Admin dashboard */}
      <Route element={<ProtectedRoute><AdminLayout /></ProtectedRoute>}>
        <Route path="/admin" element={<AdminOverview />} />
        <Route path="/admin/payments" element={<AdminPayments />} />
        <Route path="/admin/users" element={<AdminUsers />} />
        <Route path="/admin/packages" element={<AdminPackages />} />
        <Route path="/admin/vouchers" element={<AdminVouchers />} />
        <Route path="/admin/router" element={<AdminRouter />} />
      </Route>

      {/* Redirect /admin/* to /admin */}
      <Route path="/admin/*" element={<Navigate to="/admin" replace />} />

      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}