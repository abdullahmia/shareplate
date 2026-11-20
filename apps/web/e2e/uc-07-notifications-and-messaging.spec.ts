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
 * Spec 07 §7: the donor accepts a claim and the recipient's bell updates in under 5 seconds
 * (NFR-03); the recipient opens the claim chat and messages the donor, who receives it live
 * without reloading (FR-37, FR-41); the recipient then changes a channel preference (FR-42).
 */

const donorName = 'E2E Chat Kitchen';
const orgName = `E2E Chat Shelter ${Date.now()}`;
let donor: { id: string; email: string; password: string };
let recipient: { id: string; email: string; password: string };
let claimId: string;

test.beforeAll(async () => {
  donor = await createActiveUser('donor', donorName);
  recipient = await createVerifiedRecipient(orgName);
  const listing = await createListingViaApi(await apiLogin(donor.email, donor.password));
  const response = await fetch(`${API_URL}/claims`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await apiLogin(recipient.email, recipient.password)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      listingId: listing.id,
      quantity: 6,
      collectorName: 'Rahim Uddin',
      collectorPhone: '+8801711111111',
      estimatedArrivalAt: new Date(Date.now() + 3_600_000).toISOString(),
    }),
  });
  const body = (await response.json()) as { id?: string; message?: string };
  if (!body.id) throw new Error(`Creating the E2E claim failed: ${body.message}`);
  claimId = body.id;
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

test('Spec 07: live notification bell and claim chat', async ({ browser }) => {
  const donorContext = await browser.newContext();
  const recipientContext = await browser.newContext();
  const donorPage = await donorContext.newPage();
  const page = await recipientContext.newPage();

  await test.step('Both parties are signed in; the recipient has nothing unread', async () => {
    await signIn(page, recipient.email, recipient.password);
    await expect(page.getByRole('button', { name: 'Notifications (0 unread)' })).toBeVisible();
    await signIn(donorPage, donor.email, donor.password);
    await expect(donorPage.getByRole('button', { name: /Notifications \([1-9]\d* unread\)/ })).toBeVisible();
    await donorPage.goto(`/claims/${claimId}`);
  });

  await test.step('Donor accepts; the recipient bell increments within 5 seconds (NFR-03)', async () => {
    await donorPage.getByRole('region', { name: 'Respond to claim' }).getByRole('button', { name: 'Accept' }).click();
    await expect(donorPage.getByRole('heading', { name: 'Expected collector' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Notifications (1 unread)' })).toBeVisible({ timeout: 5_000 });
  });

  await test.step('Recipient opens the notification and lands on the claim', async () => {
    await page.getByRole('button', { name: 'Notifications (1 unread)' }).click();
    await page.getByRole('region', { name: 'Recent notifications' }).getByText('Claim accepted').click();
    await expect(page).toHaveURL(new RegExp(`/claims/${claimId}$`));
    await expect(page.getByRole('button', { name: 'Notifications (0 unread)' })).toBeVisible();
  });

  await test.step('Recipient messages the donor, who receives it live (FR-41)', async () => {
    const chat = page.getByRole('region', { name: 'Chat' });
    await chat.getByLabel('Message', { exact: true }).fill('Our driver Rahim is on the way');
    await chat.getByRole('button', { name: 'Send message' }).click();
    await expect(chat.getByRole('list', { name: 'Messages' })).toContainText('Our driver Rahim is on the way');

    const donorChat = donorPage.getByRole('region', { name: 'Chat' });
    await expect(donorChat.getByRole('list', { name: 'Messages' })).toContainText('Our driver Rahim is on the way', {
      timeout: 5_000,
    });
    await expect(donorChat).toContainText(orgName);
  });

  await test.step('The donor replies and the recipient sees it live', async () => {
    const donorChat = donorPage.getByRole('region', { name: 'Chat' });
    await donorChat.getByLabel('Message', { exact: true }).fill('Great, ask for Karim at the gate');
    await donorChat.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByRole('region', { name: 'Chat' }).getByRole('list', { name: 'Messages' })).toContainText(
      'Great, ask for Karim at the gate',
      { timeout: 5_000 },
    );
  });

  await test.step('Recipient turns off email for accepted claims (FR-42)', async () => {
    await page.goto('/settings/notifications');
    const email = page.getByLabel('Claim accepted: email');
    await expect(email).toBeChecked();
    await email.uncheck();
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await expect(page.getByText('Notification settings saved.')).toBeVisible();

    const { data } = await supabaseAdmin
      .from('notification_preferences')
      .select('email, sms')
      .eq('user_id', recipient.id)
      .eq('event_type', 'claim_accepted')
      .single();
    expect(data).toEqual({ email: false, sms: true });
  });

  await test.step('Messages and notifications are stored', async () => {
    const { data: messages } = await supabaseAdmin.from('messages').select('text').eq('claim_id', claimId);
    expect(messages).toHaveLength(2);
    const { data: accepted } = await supabaseAdmin
      .from('notifications')
      .select('is_read')
      .eq('user_id', recipient.id)
      .eq('event_type', 'claim_accepted')
      .single();
    expect(accepted).toEqual({ is_read: true });
  });

  await donorContext.close();
  await recipientContext.close();
});
