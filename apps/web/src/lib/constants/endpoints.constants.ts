export const ENDPOINTS = {
  HEALTH: '/health',
  AUTH: {
    REGISTER: '/auth/register',
    VERIFY_OTP: '/auth/verify-otp',
    RESEND_OTP: '/auth/resend-otp',
    LOGIN: '/auth/login',
    LOGOUT: '/auth/logout',
    PASSWORD_RESET_REQUEST: '/auth/password-reset/request',
    PASSWORD_RESET_CONFIRM: '/auth/password-reset/confirm',
    GOOGLE_CALLBACK: '/auth/google/callback',
  },
  USERS: {
    ME: '/users/me',
    DEACTIVATE: '/users/me/deactivate',
  },
  ORGANIZATIONS: {
    BASE: '/organizations',
    ME: '/organizations/me',
    BY_ID: (id: string) => `/organizations/${id}`,
    DOCUMENTS: (id: string) => `/organizations/${id}/documents`,
  },
  REFERENCE_DATA: '/reference-data',
  LISTINGS: {
    BASE: '/listings',
    DISCOVER: '/listings/discover',
    MY: '/listings/my',
    PHOTOS: '/listings/photos',
    BY_ID: (id: string) => `/listings/${id}`,
    PAUSE: (id: string) => `/listings/${id}/pause`,
    CANCEL: (id: string) => `/listings/${id}/cancel`,
    TEMPLATE: (id: string) => `/listings/${id}/template`,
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
    VERIFICATION_DETAIL: (id: string) => `/admin/verifications/${id}`,
    VERIFICATION_DECISION: (id: string) => `/admin/verifications/${id}/decision`,
    USERS: '/admin/users',
    LISTINGS: '/admin/listings',
    REPORTS: '/admin/reports',
    AUDIT_LOGS: '/admin/audit-logs',
  },
} as const;
