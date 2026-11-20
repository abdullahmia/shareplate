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
 * UC-05 (Spec 06 §8): after the donor accepts a claim, the Recipient sees the exact pickup
 * address and the 6-digit handover code and updates the collector; the Donor enters the
 * code; both screens move to Closed through Realtime and prompt for a 1–5 star rating
 * (FR-29, FR-33, FR-34, FR-35, FR-43, FR-48).
 */

const donorName = 'E2E Handover Kitchen';
const orgName = `E2E Hope Shelter ${Date.now()}`;
let donor: { id: string; email: string; password: string };
let recipient: { id: string; email: string; password: string };
let listing: { id: string; title: string };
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
  donor = await createActiveUser('donor', donorName);
  recipient = await createVerifiedRecipient(orgName);
  const donorToken = await apiLogin(donor.email, donor.password);
  const recipientToken = await apiLogin(recipient.email, recipient.password);
  listing = await createListingViaApi(donorToken, { pickupInstructions: 'Ask for Mr. Karim at the gate' });

  const claim = await api<{ id: string }>('/claims', recipientToken, 'POST', {
    listingId: listing.id,
    quantity: 8,
    collectorName: 'Rahim Uddin',
    collectorPhone: '+8801711111111',
    estimatedArrivalAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  claimId = claim.id;
  await api(`/claims/${claimId}/accept`, donorToken, 'POST');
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

test('UC-05: recipient collects with the handover code, donor confirms, both rate', async ({ browser }) => {
  const donorContext = await browser.newContext();
  const recipientContext = await browser.newContext();
  const donorPage = await donorContext.newPage();
  const page = await recipientContext.newPage();
  let code = '';

  await test.step('Recipient sees the unlocked address and handover code (FR-34, FR-35)', async () => {
    await signIn(page, recipient.email, recipient.password);
    await page.goto('/claims');
    await page.getByRole('link', { name: 'Pickup & Handover Code' }).click();
    await expect(page).toHaveURL(new RegExp(`/claims/${claimId}$`));

    await expect(page.getByRole('list', { name: 'Claim progress' }).locator('[aria-current="step"]')).toContainText('Accepted');
    await expect(page.getByText('House 7, Road 9, Dhanmondi, Dhaka')).toBeVisible();
    await expect(page.getByText('Ask for Mr. Karim at the gate')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open in Maps' })).toHaveAttribute('href', /google\.com\/maps\/dir/);

    const codeEl = page.getByLabel(/^Handover code \d( \d){5}$/);
    await expect(codeEl).toBeVisible();
    code = (await codeEl.textContent())!.trim();
    expect(code).toMatch(/^\d{6}$/);
  });

  await test.step('Recipient updates who will collect (FR-29)', async () => {
    const form = page.getByRole('form', { name: 'Collection details' });
    await form.getByLabel('Collector name').fill('Karim Mia');
    await form.getByLabel('Collector phone').fill('+8801722222222');
    await form.getByRole('button', { name: 'Save Collection Details' }).click();
    await expect(page.getByText('Collection details saved. The donor can see them.')).toBeVisible();
  });

  await test.step('Donor sees the expected collector and enters the code (FR-34)', async () => {
    await signIn(donorPage, donor.email, donor.password);
    await donorPage.goto(`/claims/${claimId}`);
    const collector = donorPage.getByRole('region', { name: 'Expected collector' });
    await expect(collector).toContainText('Karim Mia');
    await expect(collector).toContainText('+8801722222222');
    await expect(donorPage.getByLabel(/^Handover code \d/)).toHaveCount(0);

    await donorPage.getByRole('button', { name: 'Enter Handover Code' }).click();
    const dialog = donorPage.getByRole('dialog');
    await dialog.getByLabel('Digit 1').fill(code);
    await expect(dialog.getByLabel('Digit 6')).toHaveValue(code[5]!);
    await dialog.getByRole('button', { name: 'Confirm Handover' }).click();

    await expect(donorPage.getByText('Handover complete')).toBeVisible();
    await expect(donorPage.getByRole('heading', { name: `Rate ${orgName}` })).toBeVisible();
  });

  await test.step('The recipient screen moves to Closed without reloading (Realtime)', async () => {
    await expect(page.getByText('Handover complete')).toBeVisible();
    await expect(page.getByLabel(/^Handover code \d/)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: `Rate ${donorName}` })).toBeVisible();
  });

  await test.step('Both parties rate each other (FR-43)', async () => {
    await page.getByRole('radio', { name: /5 stars/ }).click();
    await page.getByLabel('Comment (optional)').fill('Generous and on time');
    await page.getByRole('button', { name: 'Submit Rating' }).click();
    await expect(page.getByText(`You rated ${donorName}`)).toBeVisible();

    await donorPage.getByRole('radio', { name: /4 stars/ }).click();
    await donorPage.getByRole('button', { name: 'Submit Rating' }).click();
    await expect(donorPage.getByText(`You rated ${orgName}`)).toBeVisible();
  });

  await test.step('The handover is stored: claim closed, code used, impact recorded (FR-48)', async () => {
    const { data: claimRow } = await supabaseAdmin
      .from('claims')
      .select('status, collector_name, collected_at, closed_at, handover_code_used_at')
      .eq('id', claimId)
      .single();
    expect(claimRow).toMatchObject({ status: 'closed', collector_name: 'Karim Mia' });
    expect(claimRow!.collected_at && claimRow!.closed_at && claimRow!.handover_code_used_at).toBeTruthy();

    const { data: ledger } = await supabaseAdmin
      .from('handover_ledger')
      .select('quantity, estimated_meals, recipient_id, donor_id')
      .eq('claim_id', claimId)
      .single();
    expect(ledger).toMatchObject({ quantity: 8, estimated_meals: 8, recipient_id: recipient.id, donor_id: donor.id });

    const { data: ratings } = await supabaseAdmin.from('ratings').select('rater_id, score').eq('claim_id', claimId);
    expect(ratings).toHaveLength(2);
  });

  await donorContext.close();
  await recipientContext.close();
});
