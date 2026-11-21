import { expect, type Page, test } from '@playwright/test';
import {
  API_URL,
  createActiveUser,
  deleteTestUser,
  ensureAdminUser,
  supabaseAdmin,
} from './support/supabase-admin';

/**
 * UC-07 (Spec 10 §7): an admin filters the analytics dashboard by area, adds a food category
 * that donors can pick at once, suspends a reported user, and finds both actions in the
 * audit log (FR-53, FR-55, FR-56, FR-57).
 */

const stamp = Date.now();
const flaggedName = `E2E Flagged Kitchen ${stamp}`;
const categoryName = `E2E Pitha ${stamp}`;
const categorySlug = `e2e-pitha-${stamp}`;
let adminAccount: { email: string; password: string };
let flagged: { id: string; email: string; password: string };
let reporter: { id: string; email: string; password: string };

test.beforeAll(async () => {
  adminAccount = await ensureAdminUser();
  flagged = await createActiveUser('donor', flaggedName);
  reporter = await createActiveUser('recipient', `E2E Reporter ${stamp}`);
  // An open report flags the user in the directory
  const { error } = await supabaseAdmin.from('reports').insert({
    reporter_id: reporter.id,
    target_type: 'user',
    target_user_id: flagged.id,
    category: 'misconduct',
    description: 'Was rude to our collector and refused the handover',
  });
  if (error) throw new Error(`Creating the report failed: ${error.message}`);
});

test.afterAll(async () => {
  // Reference rows are deactivated in the app, never deleted; the test's own row goes here
  await supabaseAdmin.from('food_categories').delete().eq('slug', categorySlug);
  if (reporter) await deleteTestUser(reporter.email);
  if (flagged) await deleteTestUser(flagged.email);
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

test('UC-07: analytics by area, new category, suspension, audit log', async ({ page }) => {
  await test.step('The admin filters the analytics dashboard by area (FR-55)', async () => {
    await signIn(page, adminAccount.email, adminAccount.password);
    const health = page.getByRole('region', { name: 'Platform health' });
    await expect(health.getByText('Avg. time-to-claim')).toBeVisible();

    const analytics = page.waitForResponse((r) => r.url().includes('/admin/analytics') && r.url().includes('areaId='));
    await page.getByLabel('Filter by area').selectOption({ label: 'Dhanmondi' });
    const response = await analytics;
    expect(response.status()).toBe(200);
    const body = (await response.json()) as { range: { areaName: string } };
    expect(body.range.areaName).toBe('Dhanmondi');
    await expect(health).toBeVisible();

    await page.getByRole('tab', { name: 'Last 7 days' }).click();
    await expect(page.getByRole('heading', { name: 'Listings per day' })).toBeVisible();
  });

  await test.step('The admin adds a food category, selectable at once (FR-57, NFR-19)', async () => {
    await page.getByRole('link', { name: 'Reference data' }).first().click();
    await expect(page).toHaveURL(/\/admin\/reference-data$/);
    await page.getByRole('button', { name: /Add food category/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Add food category' });
    await dialog.getByLabel('Name (English)').fill(categoryName);
    await dialog.getByLabel('Name (Bangla)').fill('পিঠা');
    await dialog.getByLabel('Slug').fill(categorySlug);
    await dialog.getByRole('button', { name: 'Add food category' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('row').filter({ hasText: categoryName })).toContainText('Active');

    // The listing wizard reads this public list: no deploy needed
    const reference = (await (await fetch(`${API_URL}/reference-data`)).json()) as { categories: { slug: string }[] };
    expect(reference.categories.map((c) => c.slug)).toContain(categorySlug);
  });

  await test.step('The admin suspends the reported user with a reason (FR-53)', async () => {
    await page.getByRole('link', { name: 'Users' }).first().click();
    await expect(page).toHaveURL(/\/admin\/users$/);
    await page.getByLabel('Search name, email, phone or organization').fill(flagged.email);
    const row = page.getByRole('row').filter({ hasText: flaggedName });
    await expect(row).toContainText('1 report');
    await row.getByRole('button', { name: `View ${flaggedName}` }).click();

    const drawer = page.getByRole('dialog', { name: flaggedName });
    await drawer.getByRole('button', { name: 'Suspend or ban' }).click();
    const confirm = page.getByRole('dialog', { name: `Suspend ${flaggedName}?` });
    await confirm.getByLabel(/Reason/).fill('Misconduct reported by a partner shelter');
    await confirm.getByRole('button', { name: 'Suspend account' }).click();
    await expect(confirm).toBeHidden();
    await expect(drawer.getByText('Suspended', { exact: true })).toBeVisible();
    await expect(drawer.getByText('Misconduct reported by a partner shelter')).toBeVisible();

    const { data } = await supabaseAdmin.from('users').select('status').eq('id', flagged.id).single();
    expect(data?.status).toBe('suspended');
    await drawer.getByRole('button', { name: 'Close panel' }).click();
  });

  await test.step('Both actions appear in the audit log (FR-56)', async () => {
    await page.getByRole('link', { name: 'Audit logs' }).first().click();
    await expect(page).toHaveURL(/\/admin\/audit-logs$/);
    const entries = page.getByRole('table', { name: 'Audit log entries' });

    const suspension = entries.getByRole('row').filter({ hasText: flaggedName });
    await expect(suspension).toContainText('User suspended');
    await expect(suspension).toContainText('Misconduct reported by a partner shelter');

    const category = entries.getByRole('row').filter({ hasText: categoryName });
    await expect(category).toContainText('Reference item added');
    await category.getByRole('button', { name: /Show details/ }).click();
    await expect(page.getByRole('table', { name: 'Changes' })).toContainText(categorySlug);
  });
});
