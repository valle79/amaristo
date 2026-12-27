import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { homeRouteForRole, useAuth } from '@/contexts/AuthContext';
import type { Role } from '@/types/api';

interface ProtectedRouteProps {
  allowedRoles?: Role[];
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, role } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <main className="bootError">Verificando sesión…</main>;
  }

  if (!isAuthenticated || !role) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to={homeRouteForRole(role)} replace />;
  }

  return <Outlet />;
}
