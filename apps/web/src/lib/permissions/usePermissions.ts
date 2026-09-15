import { useMemo } from 'react';
import { useAuth } from '@/providers/AuthProvider';
import { hasPermission, can as canFn, type UserRole } from './roles';

export function usePermissions() {
  const { profile } = useAuth();
  const role = profile?.role ?? null;

  return useMemo(
    () => ({
      role,
      isAuthenticated: !!profile,
      can: canFn(role),
      hasPermission: (action: string, resource: string) => hasPermission(role, action, resource),
      isAtLeast: (...roles: UserRole[]) => !!role && roles.includes(role),
    }),
    [role, profile],
  );
}
