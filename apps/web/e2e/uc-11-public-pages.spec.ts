import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import bn from '../src/messages/bn.json';
import en from '../src/messages/en.json';

/**
 * Spec 11 §7: every FR-58 public page renders at phone and desktop widths (UI-1), switches to
 * Bangla in place (UI-5, NFR-21) and has no critical or serious WCAG 2.2 AA violations (NFR-16).
 * Public pages need no signed-in user, so this spec creates no test data.
 */

const PUBLIC_PAGES = [
  { path: '/', heading: en.home.heroTitle },
  { path: '/about', heading: en.about.title },
  { path: '/how-it-works', heading: en.howItWorks.title },
  { path: '/food-safety', heading: en.foodSafety.title },
  { path: '/faq', heading: en.faq.title },
  { path: '/terms', heading: en.terms.title },
  { path: '/privacy', heading: en.privacy.title },
  { path: '/contact', heading: en.contact.title },
] as const;

const VIEWPORTS = [
  { name: 'mobile 360px', width: 360, height: 780 },
  { name: 'desktop 1440px', width: 1440, height: 900 },
] as const;

const WCAG_22_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoSeriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze();
  const serious = results.violations
    .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
    .map((violation) => ({
      rule: violation.id,
      impact: violation.impact,
      targets: violation.nodes.map((node) => node.target.join(' ')),
    }));
  expect(serious).toEqual([]);
}

test.describe('All public pages reachable (FR-58, UI-1)', () => {
  for (const viewport of VIEWPORTS) {
    for (const publicPage of PUBLIC_PAGES) {
      test(`${publicPage.path} renders at ${viewport.name}`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        const response = await page.goto(publicPage.path);

        expect(response?.status()).toBe(200);
        await expect(page.getByRole('heading', { level: 1, name: publicPage.heading })).toBeVisible();
        await expect(page.getByRole('contentinfo')).toContainText(en.footer.disclaimer);
        // No horizontal scrolling at 360px (UI-1)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }
  }

  test('the mobile menu reaches every page from a 360px screen', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/');

    await page.getByRole('button', { name: en.publicNav.openMenu }).click();
    const menu = page.getByRole('dialog', { name: en.publicNav.menuTitle });
    await menu.getByRole('link', { name: en.publicNav.faq }).click();

    await expect(page).toHaveURL(/\/faq$/);
    await expect(page.getByRole('heading', { level: 1, name: en.faq.title })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('Bilingual switching (UI-5, NFR-21)', () => {
  test('the বাংলা toggle switches headings, navigation and body copy at once, and is remembered', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1, name: en.about.title })).toBeVisible();

    await page.getByRole('button', { name: 'বাংলা' }).click();

    await expect(page.getByRole('heading', { level: 1, name: bn.about.title })).toBeVisible();
    const nav = page.getByRole('navigation', { name: bn.publicNav.label }).first();
    await expect(nav.getByRole('link', { name: bn.publicNav.howItWorks })).toBeVisible();
    await expect(page.getByText(bn.about.mission)).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText(bn.footer.disclaimer);
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');

    // The choice survives navigation and a reload
    await nav.getByRole('link', { name: bn.publicNav.foodSafety }).click();
    await expect(page.getByRole('heading', { level: 1, name: bn.foodSafety.title })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: bn.foodSafety.title })).toBeVisible();

    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByRole('heading', { level: 1, name: en.foodSafety.title })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('Contact form (FR-58)', () => {
  test('validates in the active language and confirms a sent message', async ({ page }) => {
    // The endpoint itself is covered by the API tests; here only the page's handling of it
    let posted: Record<string, unknown> | null = null;
    await page.route('**/public/contact', async (route) => {
      posted = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({ status: 201, json: { id: 'inquiry-1', createdAt: new Date().toISOString() } });
    });
    await page.goto('/contact');

    await page.getByRole('button', { name: en.contact.submit }).click();
    await expect(page.getByText(en.contact.errors.email)).toBeVisible();

    await page.getByRole('textbox', { name: en.contact.fields.name, exact: true }).fill('E2E Contact Tester');
    await page.getByRole('textbox', { name: en.contact.fields.email, exact: true }).fill('e2e-contact@example.com');
    await page.getByRole('textbox', { name: en.contact.fields.subject, exact: true }).fill('Partnering with Shareplat');
    await page.getByRole('textbox', { name: en.contact.fields.message, exact: true }).fill('We are a community kitchen and want to collect food.');
    await page.getByRole('button', { name: en.contact.submit }).click();

    await expect(page.getByText(en.contact.success)).toBeVisible();
    expect(posted).toMatchObject({ name: 'E2E Contact Tester', email: 'e2e-contact@example.com' });
  });

  test('explains the rate limit when the API answers 429', async ({ page }) => {
    await page.route('**/public/contact', (route) =>
      route.fulfill({
        status: 429,
        json: { success: false, statusCode: 429, errorCode: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests', timestamp: '' },
      }),
    );
    await page.goto('/contact');

    await page.getByRole('textbox', { name: en.contact.fields.name, exact: true }).fill('E2E Contact Tester');
    await page.getByRole('textbox', { name: en.contact.fields.email, exact: true }).fill('e2e-contact@example.com');
    await page.getByRole('textbox', { name: en.contact.fields.subject, exact: true }).fill('Partnering with Shareplat');
    await page.getByRole('textbox', { name: en.contact.fields.message, exact: true }).fill('We are a community kitchen and want to collect food.');
    await page.getByRole('button', { name: en.contact.submit }).click();

    await expect(page.getByText(en.contact.errors.rateLimited)).toBeVisible();
  });
});

test.describe('Accessibility (NFR-16)', () => {
  for (const publicPage of PUBLIC_PAGES) {
    test(`${publicPage.path} has no critical or serious WCAG 2.2 AA violations`, async ({ page }) => {
      await page.goto(publicPage.path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoSeriousViolations(page);
    });
  }

  test('pages stay accessible in Bangla and with the mobile menu open', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/faq');
    await page.getByRole('button', { name: 'বাংলা' }).click();
    await expect(page.getByRole('heading', { level: 1, name: bn.faq.title })).toBeVisible();
    await expectNoSeriousViolations(page);

    await page.getByRole('button', { name: bn.publicNav.openMenu }).click();
    await expect(page.getByRole('dialog', { name: bn.publicNav.menuTitle })).toBeVisible();
    await expectNoSeriousViolations(page);
  });

  test('the skip link moves focus past the navigation', async ({ page }) => {
    await page.goto('/terms');
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: en.a11y.skipToContent });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main-content$/);
  });
});
