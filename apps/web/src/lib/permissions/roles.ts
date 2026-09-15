export type UserRole = 'super_admin' | 'support' | 'owner' | 'manager' | 'receptionist' | 'doctor' | 'nurse';

export interface Permission {
  action: string;
  resource: string;
}

const rolePermissions: Record<UserRole, Permission[]> = {
  super_admin: [{ action: '*', resource: '*' }],
  support: [
    { action: 'view', resource: 'clinic' },
    { action: 'view', resource: 'report' },
  ],
  owner: [
    { action: 'manage', resource: 'clinic' },
    { action: 'manage', resource: 'doctor' },
    { action: 'manage', resource: 'receptionist' },
    { action: 'manage', resource: 'service' },
    { action: 'manage', resource: 'schedule' },
    { action: 'manage', resource: 'appointment' },
    { action: 'manage', resource: 'patient' },
    { action: 'manage', resource: 'communication' },
    { action: 'view', resource: 'report' },
    { action: 'manage', resource: 'subscription' },
  ],
  manager: [
    { action: 'manage', resource: 'clinic' },
    { action: 'manage', resource: 'doctor' },
    { action: 'manage', resource: 'receptionist' },
    { action: 'manage', resource: 'service' },
    { action: 'manage', resource: 'schedule' },
    { action: 'manage', resource: 'appointment' },
    { action: 'manage', resource: 'patient' },
    { action: 'manage', resource: 'communication' },
    { action: 'view', resource: 'report' },
  ],
  doctor: [
    { action: 'view', resource: 'appointment' },
    { action: 'manage', resource: 'own_appointment' },
    { action: 'view', resource: 'patient' },
    { action: 'manage', resource: 'own_schedule' },
    { action: 'view', resource: 'medical_record' },
  ],
  receptionist: [
    { action: 'manage', resource: 'appointment' },
    { action: 'view', resource: 'patient' },
    { action: 'create', resource: 'patient' },
    { action: 'view', resource: 'schedule' },
    { action: 'manage', resource: 'waitlist' },
    { action: 'manage', resource: 'communication' },
  ],
  nurse: [
    { action: 'view', resource: 'appointment' },
    { action: 'manage', resource: 'own_appointment' },
    { action: 'view', resource: 'patient' },
    { action: 'view', resource: 'schedule' },
    { action: 'view', resource: 'medical_record' },
  ],
};

export function hasPermission(role: UserRole | null, action: string, resource: string): boolean {
  if (!role) return false;
  const permissions = rolePermissions[role];
  if (!permissions) return false;
  return permissions.some(
    (p) => (p.action === '*' || p.action === action) && (p.resource === '*' || p.resource === resource),
  );
}

export function can(role: UserRole | null): {
  manage: (resource: string) => boolean;
  view: (resource: string) => boolean;
  create: (resource: string) => boolean;
} {
  return {
    manage: (resource) => hasPermission(role, 'manage', resource),
    view: (resource) => hasPermission(role, 'view', resource),
    create: (resource) => hasPermission(role, 'create', resource),
  };
}
