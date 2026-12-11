import type { ExecutionContext } from '@nestjs/common';
import { type AuthenticatedUser, ERROR_CODES, type VerificationStatus } from '@shareplate/common';
import { describe, expect, it, vi } from 'vitest';
import { VerifiedDonorGuard } from '../src/common/guards/verified-donor.guard';
import type { DatabaseService } from '../src/database/database.service';

const ORG_ID = '22222222-2222-4222-8222-222222222222';

function makeContext(user?: AuthenticatedUser) {
  const request: { user?: AuthenticatedUser } = { user };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
}

function makeGuard(row: { organization_id: string; verification_status: VerificationStatus } | null) {
  const db = {
    query: vi.fn().mockResolvedValue({ rows: row ? [row] : [] }),
  } as unknown as DatabaseService;
  return new VerifiedDonorGuard(db);
}

const donorUser: AuthenticatedUser = {
  id: 'donor-1',
  name: 'Rafi Ahmed',
  role: 'donor',
  status: 'active',
  language: 'en',
};

describe('VerifiedDonorGuard', () => {
  it.each<VerificationStatus>(['pending', 'info_requested', 'rejected'])(
    'blocks a Donor whose organization is %s with 403 DONOR_NOT_VERIFIED',
    async (status) => {
      const guard = makeGuard({ organization_id: ORG_ID, verification_status: status });
      const { context } = makeContext(donorUser);

      await expect(guard.canActivate(context)).rejects.toMatchObject({
        response: {
          errorCode: ERROR_CODES.DONOR_NOT_VERIFIED,
          details: { verificationStatus: status },
        },
      });
    },
  );

  it('blocks a newly signed-up Donor with no submitted organization', async () => {
    const guard = makeGuard(null);
    const { context } = makeContext(donorUser);

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      response: {
        errorCode: ERROR_CODES.DONOR_NOT_VERIFIED,
        details: { verificationStatus: null },
      },
    });
  });

  it('blocks non-donor roles even if an organization row exists', async () => {
    const guard = makeGuard({ organization_id: ORG_ID, verification_status: 'approved' });
    const { context } = makeContext({ ...donorUser, role: 'recipient' });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      response: { errorCode: ERROR_CODES.DONOR_NOT_VERIFIED },
    });
  });

  it('allows an admin-approved Donor and attaches organizationId to request.user', async () => {
    const guard = makeGuard({ organization_id: ORG_ID, verification_status: 'approved' });
    const { context, request } = makeContext(donorUser);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user?.organizationId).toBe(ORG_ID);
    expect(request.user?.organizationVerificationStatus).toBe('approved');
  });
});
