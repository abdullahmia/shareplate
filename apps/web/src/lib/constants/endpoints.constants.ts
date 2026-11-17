export const ENDPOINTS = {
  HEALTH: '/health',
  AUTH: {
    REGISTER: '/auth/register',
    VERIFY_OTP: '/auth/verify-otp',
    LOGIN: '/auth/login',
    LOGOUT: '/auth/logout',
  },
  USERS: {
    ME: '/users/me',
  },
  ORGANIZATIONS: {
    BASE: '/organizations',
    ME: '/organizations/me',
  },
  LISTINGS: {
    BASE: '/listings',
    DISCOVER: '/listings/discover',
    MY: '/listings/my',
  },
  CLAIMS: {
    BASE: '/claims',
    MY: '/claims/my',
  },
  NOTIFICATIONS: {
    BASE: '/notifications',
    PREFERENCES: '/notifications/preferences',
  },
  RATINGS: {
    BASE: '/ratings',
  },
  REPORTS: {
    BASE: '/reports',
  },
  IMPACT: {
    PUBLIC: '/impact/public',
    ME: '/impact/me',
  },
  ADMIN: {
    ANALYTICS: '/admin/analytics',
    VERIFICATIONS: '/admin/verifications',
    USERS: '/admin/users',
    LISTINGS: '/admin/listings',
    REPORTS: '/admin/reports',
    AUDIT_LOGS: '/admin/audit-logs',
  },
} as const;
