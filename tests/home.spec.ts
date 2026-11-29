import { expect, test } from '@playwright/test';

test('лендінг показує заголовок і форму запиту', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Що подарувати?' })).toBeVisible();
  await expect(page.getByLabel('Кому і з якої нагоди подарунок')).toBeVisible();
  const screenshotPath = testInfo.outputPath('home.png');
  await page.screenshot({ path: screenshotPath, fullPage: true });
  await testInfo.attach('home', { path: screenshotPath, contentType: 'image/png' });
});
