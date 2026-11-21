import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  createActiveUser,
  createListingViaApi,
  createVerifiedRecipient,
  deleteTestUser,
  supabaseAdmin,
} from './support/supabase-admin';

/**
 * Spec 09 §7: a Donor completes a handover, sees it on `/impact` with the meals the conversion
 * table gives, and downloads the donation summary PDF (FR-48 to FR-51).
 */

const orgName = `E2E Impact Shelter ${Date.now()}`;
let donor: { id: string; email: string; password: string };
let recipient: { id: string; email: string; password: string };
let donorToken: string;
let recipientToken: string;
let kg: { id: string; meals_per_unit: number; kg_per_unit: number };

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
  donor = await createActiveUser('donor', `E2E Impact Kitchen ${Date.now()}`);
  recipient = await createVerifiedRecipient(orgName);
  donorToken = await apiLogin(donor.email, donor.password);
  recipientToken = await apiLogin(recipient.email, recipient.password);
  const { data } = await supabaseAdmin
    .from('measurement_units')
    .select('id, meals_per_unit, kg_per_unit')
    .eq('code', 'kg')
    .single();
  kg = { id: data!.id, meals_per_unit: Number(data!.meals_per_unit), kg_per_unit: Number(data!.kg_per_unit) };
});

test.afterAll(async () => {
  if (recipient) await deleteTestUser(recipient.email);
  if (donor) await deleteTestUser(donor.email);
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  // Wait for hydration: a click before React attaches handlers would submit the form natively
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Email or Phone Number').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

/** Recipient claims `quantity` kg, the donor accepts and confirms the handover code. */
async function completeHandover(quantity: number) {
  const listing = await createListingViaApi(donorToken, { unitId: kg.id, title: `E2E Impact Rice ${Date.now()}` });
  const claim = await api<{ id: string }>('/claims', recipientToken, 'POST', {
    listingId: listing.id,
    quantity,
    collectorName: 'Rahim Uddin',
    collectorPhone: '+8801711111111',
    estimatedArrivalAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  await api(`/claims/${claim.id}/accept`, donorToken, 'POST');
  const details = await api<{ handoverCode: string }>(`/claims/${claim.id}/handover-details`, recipientToken);
  await api(`/claims/${claim.id}/confirm-handover`, donorToken, 'POST', { handoverCode: details.handoverCode });
  return listing.title;
}

test('Spec 09: handover is counted on the impact dashboard and the PDF downloads', async ({ page }) => {
  const totals = page.getByRole('region', { name: 'Impact totals' });
  const card = (label: string) => totals.locator('div').filter({ has: page.getByText(label, { exact: true }) });

  await test.step('A new donor starts with no recorded impact', async () => {
    await signIn(page, donor.email, donor.password);
    await page.getByRole('link', { name: 'Impact' }).first().click();
    await expect(page).toHaveURL(/\/impact$/);
    await expect(card('Completed handovers')).toContainText('0');
    await expect(page.getByText('No completed handovers yet')).toBeVisible();
  });

  const quantity = 10;
  const expectedMeals = Math.round(quantity * kg.meals_per_unit * 100) / 100;
  let title = '';

  await test.step('A confirmed handover is recorded with meals from the conversion table (FR-48, FR-50)', async () => {
    title = await completeHandover(quantity);
    await page.reload();
    await expect(card('Completed handovers')).toContainText('1');
    await expect(card('Meals shared')).toContainText(new Intl.NumberFormat('en-US').format(Math.round(expectedMeals)));

    const row = page.getByRole('table', { name: 'Completed handovers' }).getByRole('row').filter({ hasText: title });
    await expect(row).toContainText(orgName);
    await expect(row).toContainText('10 Kilograms (kg)');
    await expect(row).toContainText(new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(expectedMeals));

    const month = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'Asia/Dhaka' }).format(new Date());
    await expect(page.getByRole('button', { name: new RegExp(`^${month}: ${expectedMeals} meals`) })).toBeVisible();
  });

  await test.step('The donor downloads the donation summary PDF (FR-51)', async () => {
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF Summary' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^shareplate-donation-summary-\d{4}-01-01-to-\d{4}-\d{2}-\d{2}\.pdf$/);
    const file = await readFile((await download.path())!);
    expect(file.subarray(0, 5).toString()).toBe('%PDF-');
    expect(file.length).toBeGreaterThan(1000);
    await expect(page.getByText('Your donation summary has been downloaded.')).toBeVisible();
  });

  await test.step('The ledger row is stored for statistics (FR-48)', async () => {
    const { data } = await supabaseAdmin
      .from('handover_ledger')
      .select('quantity, estimated_meals, estimated_kg, donor_id, recipient_id')
      .eq('donor_id', donor.id)
      .single();
    expect(data).toMatchObject({
      quantity: quantity,
      estimated_meals: expectedMeals,
      estimated_kg: Math.round(quantity * kg.kg_per_unit * 100) / 100,
      recipient_id: recipient.id,
    });
  });
});

test('The home page shows live platform impact totals (FR-52)', async ({ page }) => {
  await page.goto('/');
  const banner = page.getByRole('region', { name: 'Platform impact statistics' });
  await expect(banner).toContainText('Meals Shared');
  // Values replace the "–" placeholders once the public totals load
  await expect(banner.getByText('–')).toHaveCount(0);
  await expect(banner.locator('p[aria-busy="false"]')).toHaveCount(4);
});
