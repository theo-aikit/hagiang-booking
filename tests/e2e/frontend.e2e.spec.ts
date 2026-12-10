import { test, expect } from '@playwright/test'

test.describe('Frontend', () => {
  test('lists homestays in Vietnamese at / and English at /en', async ({ page }) => {
    await page.goto('http://localhost:3000')
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
    await expect(page.locator('h1').first()).toContainText('homestay')

    await page.goto('http://localhost:3000/en')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('h1').first()).toContainText('homestays')
  })
})
