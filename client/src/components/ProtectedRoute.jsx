import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { PageLoader } from './Feedback.jsx';

/**
 * Guards Customer-only and Administrator-only screens. Guests are sent to
 * Login and returned afterwards (SDS 7.2); the wrong role sees "Access denied." (FR-08).
 */
export default function ProtectedRoute({ role, children }) {
  const { user, ready } = useAuth();
  const location = useLocation();

  if (!ready) return <PageLoader />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (role && user.role !== role) {
    return (
      <div className="page py-20 text-center">
        <p className="eyebrow">Error 403</p>
        <h1 className="mt-2 text-3xl font-semibold">Access denied.</h1>
        <p className="mt-3 text-muted">
          {role === 'admin' ? 'This area is only for Drapely administrators.' : 'This page is for customer accounts.'}
        </p>
        <Link to={user.dashboardRoute ?? '/'} className="btn-primary mt-8">
          Go to your home page
        </Link>
      </div>
    );
  }
  return children ?? <Outlet />;
}
