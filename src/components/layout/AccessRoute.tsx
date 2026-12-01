import { Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  canAccessPath,
  useAccessState,
  type AppPage,
} from '../../state/access';

export function AccessRoute({ page }: { page: AppPage }) {
  const access = useAccessState();
  const location = useLocation();
  if (access.isPending) return <p role="status">Checking access…</p>;
  if (access.isError)
    return <p role="alert">Unable to verify access. Reload to try again.</p>;
  return access.canAccess(page) &&
    canAccessPath(access.role, location.pathname) ? (
    <Outlet />
  ) : (
    <Navigate to="/" replace />
  );
}
