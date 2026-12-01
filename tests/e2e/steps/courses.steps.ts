import { Given, When, Then, expect } from '../fixtures/test';
import { mockCourses } from '../support/courses-api';

Given('the course service has 21 courses', async ({ page }) => {
  await mockCourses(page);
});
Then('the first course is {string}', async ({ page }, title: string) => {
  await expect(page.locator('article').first()).toContainText(title);
});
When('I view the first course', async ({ page }) => {
  await page.getByRole('link', { name: 'Review course' }).first().click();
});
Then(
  'the course review page shows {string}',
  async ({ page }, title: string) => {
    await expect(page).toHaveURL(/\/courses\/course-\d+\/view$/);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(
      page.getByText('Course content review', { exact: true }),
    ).toBeVisible();
  },
);
Then('the course count shows {string}', async ({ page }, text: string) => {
  await expect(page.getByRole('status')).toContainText(text);
});
When('I scroll to the end of the courses', async ({ page }) => {
  await page.getByRole('status').scrollIntoViewIfNeeded();
});
When('I open course filters', async ({ page }) => {
  await page.getByRole('button', { name: /^Filters/ }).click();
});
When('I apply course filters', async ({ page }) => {
  await page.getByRole('button', { name: 'Apply filters' }).click();
});
