import { test, expect } from '../fixtures/test';
import { session } from '../support/session';
import { admin, learner } from '../fixtures/users';

const transaction = {
  id: 'transaction-1',
  user: { ...learner, full_name: 'Grace Hopper' },
  wallet: 'wallet-123',
  amount: '75.50',
  status: 'success',
  transaction_type: 'credit',
  description: 'Course purchase',
  tx_id: 'TX-001',
  created_at: '2026-10-10T12:00:00Z',
  updated_at: '2026-10-10T12:00:00Z',
  deleted_at: null,
};

test('transactions filter, sort, search, paginate and recover from empty results', async ({
  page,
}) => {
  await session(page);
  const queries: URL[] = [];
  await page.route('**/api/v1/transaction/**', (route) => {
    const url = new URL(route.request().url());
    queries.push(url);
    const pageNo = Number(url.searchParams.get('page') ?? '1');
    const empty = url.searchParams.has('status');
    return route.fulfill({
      json: {
        count: empty ? 0 : 21,
        next: !empty && pageNo === 1 ? '?page=2' : null,
        previous: pageNo > 1 ? '?page=1' : null,
        results: empty ? [] : [transaction],
      },
    });
  });
  await page.route('**/api/v1/wallet/options/', (route) =>
    route.fulfill({
      json: [
        { id: 'wallet-123', user: { ...learner, full_name: 'Grace Hopper' } },
      ],
    }),
  );
  await page.goto('/transactions');
  await expect(
    page.getByRole('heading', { name: 'All Payment Transactions' }),
  ).toBeVisible();
  await expect(page.getByText('TX-001')).toBeVisible();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByLabel('Transaction status').click();
  await page.getByRole('option', { name: 'Pending' }).click();
  await drawer.getByLabel('Transaction type').click();
  await page.getByRole('option', { name: 'Debit' }).click();
  await drawer.getByLabel('Wallet').click();
  await page.getByRole('option', { name: /Grace Hopper/ }).click();
  await drawer.getByLabel('Transaction ID').fill(' TX-009 ');
  await drawer.getByLabel('Minimum amount').fill('10');
  await drawer.getByLabel('Maximum amount').fill('100');
  await drawer.getByLabel('Created after').fill('2026-10-01');
  await drawer.getByLabel('Created before').fill('2026-10-31');
  await drawer.getByLabel('Transaction sorting').click();
  await page.getByRole('option', { name: 'Highest amount' }).click();
  await drawer.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('No transactions found.')).toBeVisible();
  expect(Object.fromEntries(queries.at(-1)!.searchParams)).toMatchObject({
    status: 'pending',
    transaction_type: 'debit',
    wallet: 'wallet-123',
    tx_id: 'TX-009',
    amount_min: '10',
    amount_max: '100',
    created_at_after: '2026-10-01',
    created_at_before: '2026-10-31',
    ordering: '-amount',
    page: '1',
  });
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByText('TX-001')).toBeVisible();
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.locator('button[aria-current="page"]')).toHaveAttribute(
    'aria-label',
    'Page 2',
  );
  expect(queries.at(-1)?.searchParams.get('page')).toBe('2');
  await page.getByLabel('Search transactions').fill('Course purchase');
  await expect
    .poll(() => queries.at(-1)?.searchParams.get('search'))
    .toBe('Course purchase');
});

test('transaction list retries for admins and instructors and learners are denied', async ({
  page,
}) => {
  await session(page, admin);
  let fail = true;
  let optionCalls = 0;
  await page.route('**/api/v1/wallet/options/', (route) => {
    optionCalls++;
    return route.fulfill({ json: [] });
  });
  await page.route('**/api/v1/transaction/**', (route) =>
    fail
      ? route.fulfill({ status: 500, json: {} })
      : route.fulfill({
          json: {
            count: 1,
            next: null,
            previous: null,
            results: [transaction],
          },
        }),
  );
  await page.goto('/transactions');
  await expect(page.getByRole('alert')).toHaveText(
    'Unable to load transactions. Please try again.',
  );
  fail = false;
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await expect(page.getByLabel('Wallet')).toBeVisible();
  expect(optionCalls).toBe(1);
  await expect(page.getByText('Course purchase')).toBeVisible();
  await session(page, { ...admin, id: 'instructor-id', role: ['instructor'] });
  await page.goto('/transactions');
  await expect(page).toHaveURL('/');
  await session(page, learner);
  await page.goto('/transactions');
  await expect(page).toHaveURL(/auth\/sign-in/);
});
