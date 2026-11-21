import { test, expect } from '../fixtures/test';
import { session } from '../support/session';
import { learner, admin } from '../fixtures/users';

const order = {
  id: 'order-12345678-aaaa',
  is_free: false,
  admin_commission: '12.50',
  status: 'success',
  reject_reason: null,
  total_paid: '125.00',
  user: learner,
  instructor: admin,
  course: { id: 'course-1', title: 'Python Basics' },
  coupon: { id: 'coupon-1', code: 'SAVE10' },
  enroll: 'enroll-1',
  created_at: '2026-10-10T12:00:00Z',
  updated_at: '2026-10-10T12:00:00Z',
  deleted_at: null,
};

test('orders search, filters, detail and empty results', async ({ page }) => {
  await session(page);
  const requests: URL[] = [];
  await page.route('**/api/v1/order/user/**', (route) => {
    const url = new URL(route.request().url());
    requests.push(url);
    if (url.pathname.endsWith('/order-12345678-aaaa/'))
      return route.fulfill({ json: order });
    return route.fulfill({
      json: {
        count: url.searchParams.has('status') ? 0 : 1,
        next: null,
        previous: null,
        results: url.searchParams.has('status') ? [] : [order],
      },
    });
  });
  await page.route('**/api/v1/course/', (route) =>
    route.fulfill({ json: { count: 0, next: null, results: [] } }),
  );
  await page.route('**/api/v1/users/**', (route) =>
    new URL(route.request().url()).pathname === '/api/v1/users/'
      ? route.fulfill({ json: [] })
      : route.fallback(),
  );
  await page.route('**/api/v1/coupon/management/**', (route) =>
    route.fulfill({ json: { count: 0, next: null, results: [] } }),
  );
  await page.goto('/orders');
  await expect(page.getByRole('heading', { name: 'Orders' })).toBeVisible();
  await expect(page.getByText('Python Basics')).toBeVisible();
  const searchWait = page.waitForRequest(
    (r) => new URL(r.url()).searchParams.get('search') === 'SAVE10',
  );
  await page.getByLabel('Search orders').fill('SAVE10');
  await searchWait;
  await page.getByRole('button', { name: /^Filters/ }).click();
  const drawer = page.getByRole('dialog');
  await page.getByLabel('Order status').click();
  await page.getByRole('option', { name: 'Pending' }).click();
  await drawer.getByLabel('Payment type').click();
  await page.getByRole('option', { name: 'Paid', exact: true }).click();
  await drawer.getByLabel('Minimum total paid').fill('25');
  await drawer.getByLabel('Maximum total paid').fill('250');
  await drawer.getByLabel('Order sorting').click();
  await page.getByRole('option', { name: 'Highest amount' }).click();
  const applyWait = page.waitForRequest((r) => {
    const p = new URL(r.url()).searchParams;
    return p.get('status') === 'pending' && p.get('total_paid_min') === '25';
  });
  await drawer.getByRole('button', { name: 'Apply filters' }).click();
  await applyWait;
  expect(Object.fromEntries(requests.at(-1)!.searchParams)).toMatchObject({
    status: 'pending',
    is_free: 'false',
    total_paid_min: '25',
    total_paid_max: '250',
    ordering: '-total_paid',
    page: '1',
  });
  await expect(
    page.getByRole('heading', { name: 'No orders found' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByText('Python Basics')).toBeVisible();
  await page.getByRole('button', { name: `View order ${order.id}` }).click();
  const details = page.getByRole('dialog', { name: 'Order details' });
  await expect(details).toContainText('SAVE10');
  await expect(details).toContainText('125.00');
  await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
});

test('order list and detail failures can be retried; learners are denied access', async ({
  page,
}) => {
  await session(page);
  let failList = true;
  let failDetail = true;
  await page.route('**/api/v1/order/user/**', (route) => {
    if (route.request().url().endsWith('/order-12345678-aaaa/'))
      return route.fulfill(
        failDetail ? { status: 503, json: {} } : { json: order },
      );
    return failList
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({
          json: { count: 1, next: null, previous: null, results: [order] },
        });
  });
  await page.goto('/orders');
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
  failList = false;
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByRole('button', { name: `View order ${order.id}` }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Retry' })).toBeVisible();
  failDetail = false;
  await dialog.getByRole('button', { name: 'Retry' }).click();
  await expect(dialog).toContainText('Python Basics');

  await session(page, learner);
  await page.goto('/orders');
  await expect(page).toHaveURL(/auth\/sign-in/);
});
