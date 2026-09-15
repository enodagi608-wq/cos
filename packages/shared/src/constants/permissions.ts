export const PERMISSIONS = {
  AUTH: {
    LOGIN: 'auth.login',
    REGISTER: 'auth.register',
    LOGOUT: 'auth.logout',
  },
  CLINIC: {
    VIEW: 'clinic.view',
    EDIT: 'clinic.edit',
    SETTINGS: 'clinic.settings',
    DELETE: 'clinic.delete',
  },
  DOCTORS: {
    VIEW: 'doctors.view',
    CREATE: 'doctors.create',
    EDIT: 'doctors.edit',
    DEACTIVATE: 'doctors.deactivate',
    MANAGE_SCHEDULE: 'doctors.manage_schedule',
  },
  PATIENTS: {
    VIEW: 'patients.view',
    CREATE: 'patients.create',
    EDIT: 'patients.edit',
    VIEW_MEDICAL: 'patients.view_medical',
    EXPORT: 'patients.export',
  },
  APPOINTMENTS: {
    VIEW: 'appointments.view',
    CREATE: 'appointments.create',
    EDIT: 'appointments.edit',
    CANCEL: 'appointments.cancel',
    RESCHEDULE: 'appointments.reschedule',
    CHECKIN: 'appointments.checkin',
    COMPLETE: 'appointments.complete',
  },
  SERVICES: {
    VIEW: 'services.view',
    CREATE: 'services.create',
    EDIT: 'services.edit',
    DELETE: 'services.delete',
  },
  NOTIFICATIONS: {
    VIEW: 'notifications.view',
    SEND: 'notifications.send',
  },
  CHAT: {
    SEND: 'chat.send',
    VIEW: 'chat.view',
  },
  REPORTS: {
    VIEW: 'reports.view',
    EXPORT: 'reports.export',
  },
  SUBSCRIPTION: {
    VIEW: 'subscription.view',
    MANAGE: 'subscription.manage',
    INVOICES: 'subscription.invoices',
  },
  ADMIN: {
    CLINICS: 'admin.clinics',
    USERS: 'admin.users',
    SUPPORT: 'admin.support',
    ANALYTICS: 'admin.analytics',
  },
} as const;

export const ROLE_PERMISSIONS: Record<string, string[]> = {
  owner: Object.values(PERMISSIONS).flatMap((m) => Object.values(m)),
  manager: [
    ...Object.values(PERMISSIONS.CLINIC),
    ...Object.values(PERMISSIONS.DOCTORS),
    ...Object.values(PERMISSIONS.PATIENTS),
    ...Object.values(PERMISSIONS.APPOINTMENTS),
    ...Object.values(PERMISSIONS.SERVICES),
    ...Object.values(PERMISSIONS.NOTIFICATIONS),
    ...Object.values(PERMISSIONS.CHAT),
    ...Object.values(PERMISSIONS.REPORTS),
    PERMISSIONS.SUBSCRIPTION.VIEW,
  ],
  receptionist: [
    PERMISSIONS.APPOINTMENTS.VIEW,
    PERMISSIONS.APPOINTMENTS.CREATE,
    PERMISSIONS.APPOINTMENTS.EDIT,
    PERMISSIONS.APPOINTMENTS.CANCEL,
    PERMISSIONS.APPOINTMENTS.RESCHEDULE,
    PERMISSIONS.APPOINTMENTS.CHECKIN,
    PERMISSIONS.PATIENTS.VIEW,
    PERMISSIONS.PATIENTS.CREATE,
  ],
  doctor: [
    PERMISSIONS.APPOINTMENTS.VIEW,
    PERMISSIONS.APPOINTMENTS.COMPLETE,
    PERMISSIONS.PATIENTS.VIEW,
    PERMISSIONS.DOCTORS.VIEW,
    PERMISSIONS.NOTIFICATIONS.VIEW,
    PERMISSIONS.CHAT.VIEW,
    PERMISSIONS.CHAT.SEND,
  ],
};
