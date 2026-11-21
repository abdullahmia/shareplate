import { expect, type Page, test } from '@playwright/test';
import {
  apiLogin,
  createActiveUser,
  createListingViaApi,
  createVerifiedRecipient,
  deleteTestUser,
  supabaseAdmin,
} from './support/supabase-admin';

/**
 * UC-03 & UC-04 (Spec 05 §7): a verified Recipient filters nearby food, opens the map, and
 * submits a partial claim; the Donor sees it arrive live, accepts it, and the remaining
 * quantity updates on both screens without reloading (FR-22 to FR-26, NFR-03).
 */

const orgName = `E2E Asha Shelter ${Date.now()}`;
let donor: { id: string; email: string; password: string };
let recipient: { id: string; email: string; password: string };
let listing: { id: string; title: string };

test.beforeAll(async () => {
  donor = await createActiveUser('donor', 'E2E Kacchi House');
  recipient = await createVerifiedRecipient(orgName);
  listing = await createListingViaApi(await apiLogin(donor.email, donor.password));
});

test.afterAll(async () => {
  if (recipient) await deleteTestUser(recipient.email);
  if (donor) await deleteTestUser(donor.email);
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  // Wait for hydration: a click before React attaches handlers would submit the form natively
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Email or phone number').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test('UC-03/04: recipient discovers and claims food, donor accepts live', async ({ browser }) => {
  const donorContext = await browser.newContext();
  const recipientContext = await browser.newContext();
  const donorPage = await donorContext.newPage();
  const page = await recipientContext.newPage();

  await test.step('Donor opens their listing and waits for claims', async () => {
    await signIn(donorPage, donor.email, donor.password);
    await donorPage.goto(`/listings/${listing.id}`);
    await expect(donorPage.getByText('No claims yet')).toBeVisible();
    await expect(donorPage.getByText(/20 of 20 Portions.* available/)).toBeVisible();
  });

  await test.step('Recipient filters nearby halal food (FR-22, FR-23)', async () => {
    await signIn(page, recipient.email, recipient.password);
    await page.goto('/discover');
    await page.getByLabel('Search near').selectOption({ label: 'Dhanmondi' });
    await page.getByLabel(/Distance: within/).fill('5');
    await expect(page.getByText('Distance: within 5 km')).toBeVisible();
    await page.getByRole('group', { name: 'Dietary' }).getByRole('button', { name: 'Halal' }).click();

    const card = page.getByRole('list', { name: 'Available listings' }).getByRole('listitem').filter({ hasText: listing.title });
    await expect(card).toBeVisible();
    await expect(card).toContainText('km away');
  });

  await test.step('The map view shows approximate areas (FR-22, FR-17)', async () => {
    await page.getByRole('tab', { name: 'Map view' }).click();
    await expect(page.locator('.leaflet-container')).toBeVisible();
    await expect(page.locator('path.leaflet-interactive').first()).toBeVisible();
    await page.getByRole('tab', { name: 'List view' }).click();
  });

  await test.step('Recipient submits a partial claim (FR-24)', async () => {
    await page.getByRole('link', { name: listing.title }).click();
    await expect(page).toHaveURL(new RegExp(`/listings/${listing.id}$`));
    await expect(page.getByText('The exact pickup address is shared once the donor accepts your claim.')).toBeVisible();

    const form = page.getByRole('form', { name: 'Claim this food' });
    await expect(form.getByLabel(/Quantity/)).toHaveValue('20');
    await form.getByLabel(/Quantity/).fill('8');
    await form.getByLabel('Collector name').fill('Rahim Uddin');
    await form.getByLabel('Collector phone').fill('+8801711111111');
    await form.getByLabel('Note to donor (optional)').fill('We will bring our own containers');
    await form.getByRole('button', { name: 'Submit claim' }).click();

    await expect(page.getByRole('heading', { name: 'Your claim' })).toBeVisible();
    await expect(page.getByText('Awaiting donor')).toBeVisible();
  });

  await test.step('Donor sees the claim arrive without reloading (UC-04, real-time)', async () => {
    const claims = donorPage.getByRole('list', { name: 'Claims on this listing' });
    const row = claims.getByRole('listitem').filter({ hasText: orgName });
    await expect(row).toBeVisible();
    await expect(row).toContainText('8 Portions');
    await expect(row).toContainText('We will bring our own containers');
  });

  await test.step('Donor accepts; remaining quantity updates on both screens (FR-25, FR-26)', async () => {
    const row = donorPage.getByRole('listitem').filter({ hasText: orgName });
    await row.getByRole('button', { name: 'Accept' }).click();
    await expect(row.getByText('Accepted')).toBeVisible();
    await expect(donorPage.getByText(/12 of 20 Portions.* available/)).toBeVisible();

    // The recipient's page refreshes from the Realtime event, with no reload
    await expect(page.getByText(/12 of 20 Portions.* available/)).toBeVisible();
    await expect(page.getByText('Accepted', { exact: true })).toBeVisible();
    await expect(page.getByText('House 7, Road 9, Dhanmondi, Dhaka')).toBeVisible();
  });

  await test.step('The acceptance is stored with a one-time handover code (FR-34)', async () => {
    const { data: listingRow } = await supabaseAdmin
      .from('listings')
      .select('remaining_quantity, status')
      .eq('id', listing.id)
      .single();
    expect(listingRow).toEqual({ remaining_quantity: 12, status: 'listed' });

    const { data: claimRow } = await supabaseAdmin
      .from('claims')
      .select('id, status, quantity')
      .eq('listing_id', listing.id)
      .single();
    expect(claimRow).toMatchObject({ status: 'accepted', quantity: 8 });
    const { data: secret } = await supabaseAdmin
      .from('claim_handover_secrets')
      .select('code_plain')
      .eq('claim_id', claimRow!.id)
      .single();
    expect(secret!.code_plain).toMatch(/^\d{6}$/);
  });

  await test.step('The claim is listed under My claims', async () => {
    await page.goto('/claims');
    const card = page.getByRole('list', { name: 'Claims' }).getByRole('listitem').filter({ hasText: listing.title });
    await expect(card).toContainText('Accepted');
    await expect(card).toContainText('8 Portions');
  });

  await donorContext.close();
  await recipientContext.close();
});
