import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  createActiveUser,
  createListingViaApi,
  DEV_OTP_CODE,
  deleteTestUser,
  ensureAdminUser,
  findUserIdByEmail,
  generateSignupOtp,
  randomPassword,
  samplePdf,
  supabaseAdmin,
  uniqueEmail,
} from './support/supabase-admin';

/**
 * UC-01 (Spec 03 §7): a Recipient registers, submits its organization and a registration
 * certificate, is blocked from claiming, is approved by an Administrator, and can then claim
 * food and shows the Verified badge (FR-09 to FR-12, FR-56).
 */

const recipient = {
  email: uniqueEmail('e2e-recipient'),
  password: randomPassword(),
  orgName: `E2E Shelter ${Date.now()}`,
};
const CERTIFICATE = 'registration-certificate.pdf';

// A real listing to claim once the organization is approved (claims are validated, Spec 05)
let donor: { email: string; password: string };
let listingId: string;

test.beforeAll(async () => {
  donor = await createActiveUser('donor', 'E2E Kacchi House');
  listingId = (await createListingViaApi(await apiLogin(donor.email, donor.password))).id;
});

test.afterAll(async () => {
  await deleteTestUser(recipient.email);
  if (donor) await deleteTestUser(donor.email);
});

async function accessToken(page: Page): Promise<string> {
  const token = await page.evaluate(() => localStorage.getItem('shareplate_access_token'));
  expect(token, 'the web app stores the access token after signing in').toBeTruthy();
  return JSON.parse(token!) as string;
}

function submitClaim(request: APIRequestContext, token: string) {
  return request.post(`${API_URL}/claims`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      listingId,
      quantity: 10,
      collectorName: 'Rahima Begum',
      collectorPhone: '+8801711000000',
      estimatedArrivalAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    },
  });
}

function statusBanner(page: Page) {
  return page.getByRole('status', { name: 'Organization verification status' });
}

test('UC-01: recipient verification from registration to first claim', async ({
  browser,
  request,
}) => {
  const recipientContext = await browser.newContext();
  const page = await recipientContext.newPage();

  await test.step('Recipient registers', async () => {
    await page.goto('/register');
    await page.getByRole('tab', { name: 'Recipient Organization' }).click();
    await page.getByLabel('Organization / Contact Name').fill(recipient.orgName);
    await page.getByLabel('Email Address').fill(recipient.email);
    await page.getByLabel('Password (minimum 8 characters)').fill(recipient.password);
    await page.locator('#register-terms').check();
    await page.getByRole('button', { name: 'Create Account & Send OTP' }).click();

    await expect(page).toHaveURL(/\/verify-otp\?identifier=/);
    await expect(page.getByLabel('Email or Phone Number')).toHaveValue(recipient.email);
  });

  await test.step('Recipient verifies the sign-up OTP and signs in', async () => {
    // With the API's development code no email is sent; otherwise issue a real OTP
    const otp = DEV_OTP_CODE ?? (await generateSignupOtp(recipient.email, recipient.password));
    await page.getByLabel('6-Digit Verification Code (OTP)').fill(otp);
    await page.getByRole('button', { name: 'Verify & Activate Account' }).click();

    if (DEV_OTP_CODE) {
      // The development code activates the account without signing in
      await expect(page).toHaveURL(/\/login\?verified=1$/);
      await expect(page.getByText('Account verified. Sign in to continue.')).toBeVisible();
      await page.getByLabel('Email or Phone Number').fill(recipient.email);
      await page.getByLabel('Password').fill(recipient.password);
      await page.getByRole('button', { name: 'Sign In' }).click();
    }

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(statusBanner(page)).toContainText('Verification required');
  });

  await test.step('Recipient completes organization onboarding', async () => {
    await page.goto('/verification');
    await page.getByLabel('Organization Name').fill(recipient.orgName);
    await page.getByLabel('Organization Type').selectOption('shelter');
    await page.getByLabel('Registration Number').fill(`NGO-E2E-${Date.now()}`);
    await page.getByLabel('Estimated Beneficiaries (people served)').fill('120');
    await page.getByLabel('Contact Person').fill('Rahima Begum');
    await page.getByLabel('Contact Phone').fill('+8801711000000');
    await page.getByLabel('Address').fill('House 12, Road 5, Dhanmondi, Dhaka');
    await page.getByRole('button', { name: 'Continue to Documents' }).click();
  });

  await test.step('Recipient uploads the registration certificate and submits', async () => {
    await page.getByLabel('Document type').selectOption('registration_certificate');
    await page.locator('#onboarding-document-file').setInputFiles({
      name: CERTIFICATE,
      mimeType: 'application/pdf',
      buffer: samplePdf(),
    });
    await expect(page.getByText(CERTIFICATE)).toBeVisible();
    await page.getByRole('button', { name: 'Review Submission' }).click();
    await page.getByRole('button', { name: 'Submit for Verification' }).click();

    await expect(statusBanner(page)).toContainText('Pending review');
    await expect(page.getByText(/failed to upload/i)).toHaveCount(0);
  });

  await test.step('Claiming is blocked while the organization is unverified (FR-11)', async () => {
    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'Claim Food' })).toBeDisabled();
    await expect(statusBanner(page)).toContainText('claiming food stays disabled');

    const response = await submitClaim(request, await accessToken(page));
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ errorCode: 'RECIPIENT_NOT_VERIFIED' });
  });

  const admin = await ensureAdminUser();
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();

  await test.step('Administrator signs in', async () => {
    await adminPage.goto('/login');
    await adminPage.getByLabel('Email or Phone Number').fill(admin.email);
    await adminPage.getByLabel('Password').fill(admin.password);
    await adminPage.getByRole('button', { name: 'Sign In' }).click();
    await expect(adminPage).toHaveURL(/\/dashboard$/);
  });

  await test.step('Administrator reviews the submitted document', async () => {
    await adminPage.goto('/admin/verifications');
    await adminPage.getByRole('link', { name: recipient.orgName }).first().click();
    await expect(adminPage).toHaveURL(/\/admin\/verifications\/[0-9a-f-]{36}$/);

    // The preview loads through a short-lived signed URL to the private bucket (NFR-12)
    const preview = adminPage.locator(`iframe[title="Preview of ${CERTIFICATE}"]`);
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute(
      'src',
      /\/storage\/v1\/object\/sign\/verification-docs\//,
    );
  });

  await test.step('Administrator approves the organization (FR-10)', async () => {
    await adminPage.getByRole('button', { name: 'Approve' }).click();
    const dialog = adminPage.getByRole('dialog');
    await dialog.getByLabel('Note (optional)').fill('Registration certificate verified (E2E).');
    await dialog.getByRole('button', { name: 'Approve' }).click();

    await expect(dialog).toBeHidden();
    await expect(adminPage.getByText('Verified', { exact: true }).first()).toBeVisible();
  });

  await test.step('Approval is audited and starts document retention (FR-56, Sec 6.3)', async () => {
    const ownerId = await findUserIdByEmail(recipient.email);
    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id, verification_status, verified_badge')
      .eq('owner_user_id', ownerId!)
      .single();
    expect(org).toMatchObject({ verification_status: 'approved', verified_badge: true });

    const { data: audit } = await supabaseAdmin
      .from('audit_logs')
      .select('action, reason')
      .eq('target_id', org!.id);
    expect(audit).toEqual([
      { action: 'org.verify.approve', reason: 'Registration certificate verified (E2E).' },
    ]);

    const { data: docs } = await supabaseAdmin
      .from('organization_documents')
      .select('expires_retention_at')
      .eq('organization_id', org!.id);
    expect(docs).toHaveLength(1);
    const retentionDays =
      (new Date(docs![0]!.expires_retention_at as string).getTime() - Date.now()) / 86_400_000;
    expect(retentionDays).toBeGreaterThan(364);
    expect(retentionDays).toBeLessThan(367);
  });

  await test.step('Recipient refreshes, sees the Verified badge and can claim (FR-12)', async () => {
    await page.reload();
    await expect(statusBanner(page)).toContainText('Organization verified');
    await expect(statusBanner(page).getByText('Verified', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Claim Food' })).toHaveCount(0);

    const response = await submitClaim(request, await accessToken(page));
    expect(response.status()).toBe(201);
    expect(await response.json()).toMatchObject({ status: 'claimed' });
  });

  await adminContext.close();
  await recipientContext.close();
});
