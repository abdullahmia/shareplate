export const QUERY_KEYS = {
  ME: ['me'] as const,
  MY_ORGANIZATION: ['my-organization'] as const,
  LISTINGS: ['listings'] as const,
  LISTING_DETAIL: (id: string) => ['listings', id] as const,
  CLAIMS: ['claims'] as const,
  CLAIM_DETAIL: (id: string) => ['claims', id] as const,
  NOTIFICATIONS: ['notifications'] as const,
  PUBLIC_IMPACT: ['impact', 'public'] as const,
  MY_IMPACT: ['impact', 'me'] as const,
  ADMIN_ANALYTICS: ['admin', 'analytics'] as const,
  ADMIN_VERIFICATIONS: ['admin', 'verifications'] as const,
  ADMIN_VERIFICATION_QUEUE: (params: Record<string, unknown>) =>
    ['admin', 'verifications', 'queue', params] as const,
  ADMIN_VERIFICATION_DETAIL: (id: string) => ['admin', 'verifications', id] as const,
  ADMIN_USERS: ['admin', 'users'] as const,
  ADMIN_AUDIT_LOGS: ['admin', 'audit-logs'] as const,
  REFERENCE_DATA: ['reference-data'] as const,
} as const;
