import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

type ProtectedRouteProps = {
  children: React.ReactNode;
  allowedRoles?: string[];
  requiredPermission?: string;
  blockFinancialForAgronomo?: boolean;
};

export function ProtectedRoute({
  children,
  allowedRoles,
  requiredPermission,
  blockFinancialForAgronomo = false,
}: ProtectedRouteProps) {
  const { user, role, loading, hasPermission } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full w-full p-8 text-[var(--color-muted)]">
        Carregando permissões...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/" replace />;
  }

  const normalizedRole = String(role || '').toUpperCase();
  const isAdmin = normalizedRole === 'ADMIN' || hasPermission('view_all_clients');

  if (blockFinancialForAgronomo && normalizedRole === 'AGRONOMO' && !isAdmin) {
    return <Navigate to="/dashboard/agronomo" replace />;
  }

  if (requiredPermission && !isAdmin && !hasPermission(requiredPermission)) {
    return <Navigate to="/dashboard" replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !isAdmin) {
    const allowedSet = new Set(allowedRoles.map((r) => r.toUpperCase()));
    if (!allowedSet.has(normalizedRole)) {
      return <Navigate to="/dashboard" replace />;
    }
  }

  return <>{children}</>;
}
