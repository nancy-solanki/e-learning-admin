import { test, expect } from '../fixtures/test';
import { session, sessionAs } from '../support/session';
import { admin } from '../fixtures/users';

const rejected = {
  id: 'audit-1111',
  created_at: '2026-12-07T10:00:00Z',
  category: 'moderation',
  action: 'course.rejected',
  action_label: 'Course rejected',
  outcome: 'success',
  actor_id: admin.id,
  actor_label: 'ada@example.com',
  actor_role: 'admin',
  target_type: 'course',
  target_id: 'course-1',
  target_label: 'Python Basics',
  changes: { status: { from: 'in-review', to: 'rejected' } },
  metadata: { reject_reason: 'Audio is missing' },
  ip_address: '203.0.113.9',
  user_agent: 'Browser/1.0',
};

const failedSignIn = {
  ...rejected,
  id: 'audit-2222',
  category: 'auth',
  action: 'auth.login_failed',
  action_label: 'Sign-in failed',
  outcome: 'failure',
  actor_id: null,
  actor_label: 'intruder@example.com',
  actor_role: '',
  target_type: '',
  target_id: '',
  target_label: '',
  changes: {},
  metadata: { method: 'password', reason: 'no_active_account' },
};

const page1 = {
  count: 2,
  next: null,
  previous: null,
  results: [rejected, failedSignIn],
};

test('admins search, filter, and inspect audit entries', async ({
  controls,
  page,
}) => {
  await session(page);
  const requests: URL[] = [];
  await page.route('**/api/v1/audit/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/v1/audit/audit-1111/')
      return route.fulfill({ json: rejected });
    requests.push(url);
    const empty = url.searchParams.has('outcome');
    return route.fulfill({
      json: empty
        ? { count: 0, next: null, previous: null, results: [] }
        : page1,
    });
  });
  await page.route('**/api/v1/users/**', (route) =>
    new URL(route.request().url()).pathname === '/api/v1/users/'
      ? route.fulfill({ json: [] })
      : route.fallback(),
  );

  await page.goto('/');
  await controls.openNavigation();
  await page.getByRole('link', { name: 'Audit log', exact: true }).click();
  await expect(page).toHaveURL(/\/audit-log$/);
  await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible();
  await expect(page.getByText('Python Basics')).toBeVisible();
  await expect(page.getByText('intruder@example.com')).toBeVisible();
  await expect(page.getByText('Failed', { exact: true })).toBeVisible();
  expect(Object.fromEntries(requests[0].searchParams)).toEqual({
    ordering: '-created_at',
    page: '1',
  });

  const searchWait = page.waitForRequest(
    (r) => new URL(r.url()).searchParams.get('search') === 'intruder',
  );
  await page.getByLabel('Search audit log').fill('intruder');
  await searchWait;

  await page.getByRole('button', { name: /^Filters/ }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByLabel('Category').click();
  await page.getByRole('option', { name: 'Authentication' }).click();
  await drawer.getByLabel('Action').click();
  await expect(
    page.getByRole('option', { name: 'Course rejected' }),
  ).toHaveCount(0);
  await page.getByRole('option', { name: 'Sign-in failed' }).click();
  await drawer.getByLabel('Outcome').click();
  await page.getByRole('option', { name: 'Failure' }).click();
  await drawer.getByLabel('Target ID').fill('  user-9  ');
  await drawer.getByLabel('From date').fill('2026-12-01');
  const applyWait = page.waitForRequest(
    (r) => new URL(r.url()).searchParams.get('outcome') === 'failure',
  );
  await drawer.getByRole('button', { name: 'Apply filters' }).click();
  await applyWait;
  expect(Object.fromEntries(requests.at(-1)!.searchParams)).toEqual({
    category: 'auth',
    action: 'auth.login_failed',
    outcome: 'failure',
    target_id: 'user-9',
    created_at_after: '2026-12-01',
    ordering: '-created_at',
    search: 'intruder',
    page: '1',
  });
  await expect(
    page.getByRole('heading', { name: 'No audit entries found' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByLabel('Search audit log').fill('');
  await expect(page.getByText('Python Basics')).toBeVisible();

  await page
    .getByRole('button', { name: `View audit entry ${rejected.id}` })
    .click();
  await expect(page).toHaveURL(/entry=audit-1111/);
  const details = page.getByRole('dialog', { name: 'Audit entry' });
  await expect(details).toContainText('Course rejected');
  await expect(details).toContainText('203.0.113.9');
  const changes = details.getByRole('table');
  await expect(changes.getByRole('row', { name: /status/i })).toContainText(
    'in-review',
  );
  await expect(changes.getByRole('row', { name: /status/i })).toContainText(
    'rejected',
  );
  await expect(details).toContainText('Audio is missing');
  await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
  await expect(page).not.toHaveURL(/entry=/);
});

test('audit list and entry failures can be retried', async ({ page }) => {
  await session(page);
  let failList = true;
  let failDetail = true;
  await page.route('**/api/v1/audit/**', (route) => {
    if (new URL(route.request().url()).pathname === '/api/v1/audit/audit-1111/')
      return route.fulfill(
        failDetail ? { status: 503, json: {} } : { json: rejected },
      );
    return route.fulfill(
      failList ? { status: 503, json: {} } : { json: page1 },
    );
  });
  await page.goto('/audit-log');
  await expect(
    page.getByText('Unable to load the audit log. Please try again.'),
  ).toBeVisible();
  failList = false;
  await page.getByRole('button', { name: 'Retry' }).click();
  await page
    .getByRole('button', { name: `View audit entry ${rejected.id}` })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Retry' })).toBeVisible();
  failDetail = false;
  await dialog.getByRole('button', { name: 'Retry' }).click();
  await expect(dialog).toContainText('Audio is missing');
});

for (const role of ['learner', 'instructor']) {
  test(`${role} cannot open the audit log or request its data`, async ({
    controls,
    page,
  }) => {
    await sessionAs(page, role);
    const requests: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/v1/audit/')) {
        requests.push(request.url());
      }
    });

    await page.goto('/audit-log');
    if (role === 'learner') {
      await expect(page).toHaveURL('/auth/sign-in');
    } else {
      await expect(page).toHaveURL('/');
      await controls.openNavigation();
    }
    await expect(
      page.getByRole('link', { name: 'Audit log', exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Audit log' })).toHaveCount(
      0,
    );
    expect(requests).toEqual([]);
  });
}
