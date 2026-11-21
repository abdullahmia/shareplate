import { expect, type Page, test } from '@playwright/test';
import { createActiveUser, deleteTestUser, samplePng, supabaseAdmin } from './support/supabase-admin';

/**
 * UC-02 (Spec 04 §7): a Donor posts surplus food through the 3-step wizard with two photos
 * and the food-safety confirmation, sees it under Active listings, pauses and resumes it,
 * then repeats it as a template (FR-14 to FR-20, UI-3, NFR-22).
 */

const title = `E2E Chicken Biryani ${Date.now()}`;
let donor: { id: string; email: string; password: string };

test.beforeAll(async () => {
  donor = await createActiveUser('donor', 'E2E Kacchi House');
});

test.afterAll(async () => {
  if (donor) await deleteTestUser(donor.email);
});

function listingCard(page: Page) {
  return page.getByRole('list', { name: 'Listings' }).getByRole('listitem').filter({ hasText: title });
}

async function confirmSafetyAndContinue(page: Page) {
  await expect(page.getByRole('heading', { name: 'Food safety guidelines' })).toBeVisible();
  await page.getByLabel(/I confirm this food is safe/).check();
  await page.getByRole('button', { name: 'Continue to pickup' }).click();
}

test('UC-02: donor posts, manages and repeats a food listing', async ({ page }) => {
  let firstListingId = '';

  await test.step('Donor signs in', async () => {
    await page.goto('/login');
    await page.getByLabel('Email or phone number').fill(donor.email);
    await page.getByLabel('Password').fill(donor.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  await test.step('Step 1: food details and 2 photos (FR-14, FR-16)', async () => {
    await page.goto('/listings/new');
    await page.getByLabel('Title').fill(title);
    await page.getByLabel('Food category').selectOption({ label: 'Cooked Meals' });
    await page.getByLabel('Quantity').fill('25');
    await page.getByRole('button', { name: 'Halal' }).click();
    await page.getByLabel('Storage notes').fill('Kept hot in insulated containers');
    await page.locator('#listing-photos-gallery').setInputFiles([
      { name: 'tray-1.png', mimeType: 'image/png', buffer: samplePng() },
      { name: 'tray-2.png', mimeType: 'image/png', buffer: samplePng() },
    ]);
    await expect(page.getByRole('list', { name: 'Uploaded photos' }).getByRole('img')).toHaveCount(2);
    await page.getByRole('button', { name: 'Continue to safety & timing' }).click();
  });

  await test.step('Step 2: safety confirmation is mandatory (NFR-22)', async () => {
    await page.getByRole('button', { name: 'Continue to pickup' }).click();
    await expect(page.getByText('Please confirm the food is safe and fresh before publishing')).toBeVisible();
    await confirmSafetyAndContinue(page);
  });

  await test.step('Step 3: pickup location and publish (FR-17)', async () => {
    await expect(page.getByText('Exact address is hidden until you accept a claim')).toBeVisible();
    await page.getByLabel('Area').selectOption({ label: 'Dhanmondi' });
    await expect(page.getByText('Pin set to the centre of Dhanmondi')).toBeVisible();
    await page.getByLabel('Exact pickup address').fill('House 12, Road 5, Dhanmondi, Dhaka');
    await page.getByLabel('Contact phone for pickup').fill('+8801711000000');
    await page.getByRole('button', { name: 'Publish listing' }).click();

    await expect(page).toHaveURL(/\/listings\/[0-9a-f-]{36}\?published=1$/);
    await expect(page.getByText('Your listing is live')).toBeVisible();
    firstListingId = new URL(page.url()).pathname.split('/').pop()!;
  });

  await test.step('The listing is stored with photos and a private exact address', async () => {
    const { data: listing } = await supabaseAdmin
      .from('listings')
      .select('status, photos, dietary_tags, safety_confirmed')
      .eq('id', firstListingId)
      .single();
    expect(listing).toMatchObject({ status: 'listed', dietary_tags: ['halal'], safety_confirmed: true });
    expect(listing!.photos).toHaveLength(2);

    const { data: location } = await supabaseAdmin
      .from('listing_private_locations')
      .select('exact_address')
      .eq('listing_id', firstListingId)
      .single();
    expect(location).toEqual({ exact_address: 'House 12, Road 5, Dhanmondi, Dhaka' });
  });

  await test.step('It appears under Active listings', async () => {
    await page.goto('/listings');
    await expect(listingCard(page)).toBeVisible();
    await expect(listingCard(page).getByText('Active', { exact: true })).toBeVisible();
  });

  await test.step('Donor pauses and resumes the listing (FR-18)', async () => {
    await listingCard(page).getByRole('button', { name: 'Pause' }).click();
    await expect(listingCard(page)).toHaveCount(0);

    await page.getByRole('tab', { name: /Paused/ }).click();
    await expect(listingCard(page).getByText('Paused', { exact: true })).toBeVisible();
    await listingCard(page).getByRole('button', { name: 'Resume' }).click();
    await expect(listingCard(page)).toHaveCount(0);

    await page.getByRole('tab', { name: /Active/ }).click();
    await expect(listingCard(page).getByText('Active', { exact: true })).toBeVisible();
  });

  await test.step('Donor repeats the listing as a template (FR-20)', async () => {
    await listingCard(page).getByRole('link', { name: 'Repeat listing' }).click();
    await expect(page).toHaveURL(/\/listings\/new\?template=/);
    await expect(page.getByLabel('Title')).toHaveValue(title);
    await expect(page.getByRole('list', { name: 'Uploaded photos' }).getByRole('img')).toHaveCount(2);
    await page.getByRole('button', { name: 'Continue to safety & timing' }).click();

    // Safety is confirmed afresh for every listing
    await expect(page.getByLabel(/I confirm this food is safe/)).not.toBeChecked();
    await confirmSafetyAndContinue(page);

    await expect(page.getByLabel('Exact pickup address')).toHaveValue('House 12, Road 5, Dhanmondi, Dhaka');
    await page.getByRole('button', { name: 'Publish listing' }).click();
    await expect(page.getByText('Your listing is live')).toBeVisible();

    const repeatedId = new URL(page.url()).pathname.split('/').pop()!;
    const { data: repeated } = await supabaseAdmin
      .from('listings')
      .select('template_source_id, status')
      .eq('id', repeatedId)
      .single();
    expect(repeated).toEqual({ template_source_id: firstListingId, status: 'listed' });
  });
});
