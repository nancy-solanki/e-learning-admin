import { mockSignIn } from '../support/auth-api';
import { mockCourses } from '../support/courses-api';
import { test, expect } from '../fixtures/test';
import { admin } from '../fixtures/users';
import { sessionAs } from '../support/session';

test('instructor sign-in returns to the requested course page', async ({
  controls,
  page,
}) => {
  let signedIn = false;
  await page.route('**/api/v1/auth/staff/sign-in/', (route) => {
    signedIn = true;
    return route.fulfill({ json: {} });
  });
  await page.route('**/api/v1/users/me/', (route) =>
    route.fulfill({
      status: signedIn ? 200 : 401,
      json: signedIn ? { ...admin, role: 'instructor' } : {},
    }),
  );
  await mockCourses(page);

  await page.goto('/courses');
  await expect(page).toHaveURL('/auth/sign-in');
  await controls.signIn(admin.email, 'password');

  await expect(page).toHaveURL('/courses');
  await expect(
    page.getByRole('heading', { name: 'My Courses · 21' }),
  ).toBeVisible();
});

test('sign-in success, home navigation, and failed server logout', async ({
  controls,
  page,
}) => {
  await mockSignIn(page);
  await page.route('**/api/v1/auth/sign-out/', (route) =>
    route.fulfill({ status: 500, json: {} }),
  );
  await page.goto('/auth/sign-in');
  await controls.signIn(admin.email, 'password');
  await expect(
    page.getByRole('heading', { name: 'Admin dashboard' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Profile', exact: true }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await controls.openNavigation();
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(
    page.getByText('Unable to log out. Please try again.'),
  ).toBeVisible();
  await page.route('**/api/v1/auth/sign-out/', (route) =>
    route.fulfill({ status: 204 }),
  );
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/auth\/sign-in/);
  expect(
    await page.evaluate(() => localStorage.getItem('learninfy.auth')),
  ).toBeNull();
});

test('learners are redirected to sign-in instead of entering the portal', async ({
  page,
}) => {
  await sessionAs(page, 'learner');
  await page.goto('/');
  await expect(page).toHaveURL('/auth/sign-in');
  await expect(page.getByLabel('Email')).toBeVisible();
});

test('invalid credentials and failed profile fetch leave no session', async ({
  controls,
  page,
}) => {
  await page.route('**/api/v1/auth/staff/sign-in/', (route) =>
    route.fulfill({ status: 401, json: { detail: 'Invalid credentials' } }),
  );
  await page.goto('/auth/sign-in');
  await controls.signIn(admin.email, 'password');
  await expect(page.getByRole('alert')).toHaveText('Invalid credentials');
  await page.route('**/api/v1/auth/staff/sign-in/', (route) =>
    route.fulfill({ json: {} }),
  );
  await page.route('**/api/v1/users/me/', (route) =>
    route.fulfill({ status: 500, json: { detail: 'Unavailable' } }),
  );
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Unavailable');
  expect(
    await page.evaluate(() => localStorage.getItem('learninfy.auth')),
  ).toBeNull();
});

test('sign-in toggles password visibility and submits short passwords unchanged', async ({
  page,
}) => {
  let submitted: unknown;
  await page.route('**/api/v1/auth/staff/sign-in/', (route) => {
    submitted = route.request().postDataJSON();
    return route.fulfill({
      status: 401,
      json: { detail: 'Invalid credentials' },
    });
  });
  await page.goto('/auth/sign-in');
  await expect(page.locator('img[src="/icons/favicon.svg"]')).toBeVisible();
  await page.getByLabel('Email').fill(admin.email);
  const password = page.getByLabel('Password', { exact: true });
  await password.fill('x');
  await expect(password).toHaveAttribute('type', 'password');
  await page
    .getByRole('button', { name: 'Show password', exact: true })
    .click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(password).toHaveValue('x');
  expect(submitted).toBeUndefined();
  await page
    .getByRole('button', { name: 'Hide password', exact: true })
    .click();
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid credentials');
  expect(submitted).toEqual({ email: admin.email, password: 'x' });
});

test('forgot password validates email and reports delivery success and failure', async ({
  page,
}) => {
  let payload: unknown;
  let fail = false;
  await page.route('**/api/v1/auth/send-reset-password-email/', (route) => {
    payload = route.request().postDataJSON();
    return fail
      ? route.fulfill({
          status: 503,
          json: { detail: 'Mail service unavailable' },
        })
      : route.fulfill({ json: { message: 'Reset link sent.' } });
  });
  await page.goto('/auth/forgot-password');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText('Enter a valid email address.')).toBeVisible();
  await page.getByLabel('Email').fill('ada@example.com');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('alert')).toContainText('Reset link sent.');
  expect(payload).toEqual({ email: 'ada@example.com' });
  fail = true;
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Mail service unavailable',
  );
  await page.getByRole('link', { name: 'Go to sign in' }).click();
  await expect(page).toHaveURL('/auth/sign-in');
});

test('password reset and account activation submit the correct payloads', async ({
  page,
}) => {
  const calls: { path: string; body: unknown }[] = [];
  await page.route('**/api/v1/auth/reset-password/**', (route) => {
    calls.push({
      path: new URL(route.request().url()).pathname,
      body: route.request().postDataJSON(),
    });
    return route.fulfill({ json: { message: 'Password reset successfully.' } });
  });
  await page.route('**/api/v1/auth/activate-account/**', (route) => {
    calls.push({
      path: new URL(route.request().url()).pathname,
      body: route.request().postDataJSON(),
    });
    return route.fulfill({ json: { message: 'Account activated.' } });
  });
  await page.goto('/auth/reset-password/user-1/reset-token');
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(
    page.getByText('Password must be at least 8 characters.'),
  ).toBeVisible();
  await page
    .getByPlaceholder('At least 8 characters')
    .fill('new-strong-password');
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Password reset successfully.',
  );
  await page.goto('/auth/activate-account/user-2/activation-token');
  await page.getByRole('button', { name: 'Activate account' }).click();
  await expect(page.getByRole('alert')).toContainText('Account activated.');
  expect(calls).toEqual([
    {
      path: '/api/v1/auth/reset-password/reset-token/user-1/',
      body: { password: 'new-strong-password' },
    },
    {
      path: '/api/v1/auth/activate-account/user-2/activation-token/',
      body: {},
    },
  ]);
});

test('invalid password reset links show the server error', async ({ page }) => {
  await page.route('**/api/v1/auth/reset-password/**', (route) =>
    route.fulfill({ status: 400, json: { detail: 'This link has expired.' } }),
  );
  await page.goto('/auth/reset-password/user-1/expired-token');
  await page.getByPlaceholder('At least 8 characters').fill('valid-password');
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByRole('alert')).toContainText('This link has expired.');
});
