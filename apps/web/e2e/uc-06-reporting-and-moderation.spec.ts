import { expect, type Page, test } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  createActiveUser,
  createListingViaApi,
  createVerifiedRecipient,
  deleteTestUser,
  ensureAdminUser,
  samplePng,
  supabaseAdmin,
} from './support/supabase-admin';

/**
 * UC-06 (Spec 08 §7): a Recipient reports a food safety problem with a photo on a completed
 * claim; an admin reviews the photo evidence and suspends the Donor with outcome notes; the
 * Donor is blocked at once and cannot post listings (FR-44, FR-46).
 */

const donorName = `E2E Spoiled Kitchen ${Date.now()}`;
const orgName = `E2E Safety Shelter ${Date.now()}`;
let donor: { id: string; email: string; password: string };
let recipient: { id: string; email: string; password: string };
let adminAccount: { email: string; password: string };
let donorToken: string;
let claimId: string;

async function api<T>(path: string, token: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await response.json()) as T & { message?: string };
  if (!response.ok) throw new Error(`${method} ${path} failed: ${json.message ?? response.status}`);
  return json;
}

test.beforeAll(async () => {
  adminAccount = await ensureAdminUser();
  donor = await createActiveUser('donor', donorName);
  recipient = await createVerifiedRecipient(orgName);
  donorToken = await apiLogin(donor.email, donor.password);
  const recipientToken = await apiLogin(recipient.email, recipient.password);
  const listing = await createListingViaApi(donorToken);

  // A completed handover: the recipient found a problem with food they collected
  const claim = await api<{ id: string }>('/claims', recipientToken, 'POST', {
    listingId: listing.id,
    quantity: 5,
    collectorName: 'Rahim Uddin',
    collectorPhone: '+8801711111111',
    estimatedArrivalAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  claimId = claim.id;
  await api(`/claims/${claimId}/accept`, donorToken, 'POST');
  const details = await api<{ handoverCode: string }>(`/claims/${claimId}/handover-details`, recipientToken);
  await api(`/claims/${claimId}/confirm-handover`, donorToken, 'POST', { handoverCode: details.handoverCode });
});

test.afterAll(async () => {
  if (recipient) await deleteTestUser(recipient.email);
  if (donor) await deleteTestUser(donor.email);
});

async function signIn(page: Page, email: string, password: string, landing = /\/dashboard$/) {
  await page.goto('/login');
  // Wait for hydration: a click before React attaches handlers would submit the form natively
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Email or phone number').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(landing);
}

test('UC-06: food safety report, admin suspension, donor blocked', async ({ browser }) => {
  const recipientContext = await browser.newContext();
  const donorContext = await browser.newContext();
  const adminContext = await browser.newContext();
  const page = await recipientContext.newPage();
  const donorPage = await donorContext.newPage();
  const adminPage = await adminContext.newPage();

  await test.step('Recipient reports a food safety problem with a photo (FR-44)', async () => {
    await signIn(page, recipient.email, recipient.password);
    await page.goto(`/claims/${claimId}`);
    await expect(page.getByText('Handover complete')).toBeVisible();
    await page.getByRole('button', { name: 'Report a problem' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('What happened?')).toHaveValue('food_safety_or_quality');
    await dialog.getByLabel('Describe the problem').fill('The biryani smelled sour and two children felt sick.');
    await dialog.getByRole('button', { name: 'Send report' }).click();
    await expect(dialog.getByText('Add at least one photo of the food problem')).toBeVisible();

    await dialog.getByLabel(/Photos \(at least 1 required/).setInputFiles({
      name: 'spoiled-biryani.png',
      mimeType: 'image/png',
      buffer: samplePng(),
    });
    await expect(dialog.getByAltText('Evidence photo 1')).toBeVisible();
    await dialog.getByRole('button', { name: 'Send report' }).click();
    await expect(dialog.getByText('Thank you. Your report was sent to the Shareplate team for review.')).toBeVisible();
  });

  await test.step('The donor is signed in and can reach the listing form', async () => {
    await signIn(donorPage, donor.email, donor.password);
    await donorPage.goto('/listings/new');
    await expect(donorPage).toHaveURL(/\/listings\/new$/);
  });

  await test.step('Admin finds the priority report and views the photo evidence (FR-46)', async () => {
    await signIn(adminPage, adminAccount.email, adminAccount.password, /\/(dashboard|admin)/);
    await adminPage.goto('/admin/reports');
    const row = adminPage.getByRole('row').filter({ hasText: donorName });
    await expect(row).toContainText('Priority');
    await expect(row).toContainText('Food quality or safety problem');
    await row.getByRole('link', { name: 'Review' }).click();

    await expect(adminPage.getByText('The biryani smelled sour and two children felt sick.')).toBeVisible();
    const photo = adminPage.getByAltText('Evidence photo 1');
    await expect(photo).toBeVisible();
    // The signed link actually serves the private image
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    await adminPage.getByRole('button', { name: 'Start review' }).click();
    await expect(adminPage.getByText('Under review')).toBeVisible();
  });

  await test.step('Admin suspends the donor with outcome notes (FR-46, UI-6)', async () => {
    await adminPage.getByLabel(/Suspend user/).check();
    await adminPage.getByLabel(/Outcome notes/).fill('Photo confirms spoiled food; children fell ill. Suspended pending review.');
    await adminPage.getByRole('button', { name: 'Review decision' }).click();
    const confirm = adminPage.getByRole('dialog');
    await expect(confirm).toContainText('will be signed out and blocked immediately');
    await confirm.getByRole('button', { name: 'Confirm: Suspend user' }).click();
    await expect(adminPage.getByText('Resolved: Suspend user')).toBeVisible();
  });

  await test.step('The donor is blocked immediately and cannot post (FR-46)', async () => {
    const response = await fetch(`${API_URL}/listings`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${donorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(response.status).toBe(403);
    expect(((await response.json()) as { errorCode: string }).errorCode).toBe('ACCOUNT_RESTRICTED');

    // The open web session is signed out on its next request: the bell's poll may already have
    // done it, otherwise reloading the listing form does
    await donorPage.reload();
    await expect(donorPage).toHaveURL(/\/login\?restricted=1$/);
    await expect(donorPage.getByText(/Your account has been restricted by Shareplate moderation/)).toBeVisible();
  });

  await test.step('The outcome is recorded and the reporter is told', async () => {
    const { data: user } = await supabaseAdmin.from('users').select('status').eq('id', donor.id).single();
    expect(user).toEqual({ status: 'suspended' });

    const { data: audit } = await supabaseAdmin
      .from('audit_logs')
      .select('action, reason')
      .eq('target_id', donor.id)
      .eq('action', 'user.suspend');
    expect(audit).toHaveLength(1);
    expect(audit![0]!.reason).toContain('Photo confirms spoiled food');

    await page.goto('/reports');
    const report = page.getByRole('list', { name: 'My reports' }).getByRole('listitem').first();
    await expect(report).toContainText('Resolved');
    await expect(report).toContainText('action taken');
  });

  await recipientContext.close();
  await donorContext.close();
  await adminContext.close();
});
