import { test, expect, Page } from '@playwright/test'
import { login } from '../helpers/login'
import { seedTestUser, cleanupTestUser, testUser } from '../helpers/seedUser'

test.describe('Admin Panel', () => {
  let page: Page
  const cspErrors: string[] = []

  test.beforeAll(async ({ browser }) => {
    await seedTestUser()

    const context = await browser.newContext()
    page = await context.newPage()
    // The security headers (issue #9) must not break the admin panel.
    page.on('console', (m) => {
      if (m.type() === 'error' && /Content Security Policy|Content-Security-Policy/i.test(m.text())) cspErrors.push(m.text())
    })

    await login({ page, user: testUser })
  })

  test.afterAll(async () => {
    await cleanupTestUser()
  })

  test('opens the booking queue, a booking and a guide (rich text editor) without CSP errors', async () => {
    await page.goto('http://localhost:3000/admin/collections/bookings')
    await expect(page.locator('h1').first()).toBeVisible()
    const first = page.locator('table tbody tr a').first()
    if (await first.count()) {
      await first.click()
      await expect(page.locator('#field-status, [id^="field-status"]').first()).toBeVisible()
    }
    await page.goto('http://localhost:3000/admin/collections/posts')
    await page.locator('table tbody tr a').first().click()
    await expect(page.locator('[data-lexical-editor="true"]').first()).toBeVisible()
    expect(cspErrors).toEqual([])
  })

  test('can navigate to dashboard', async () => {
    await page.goto('http://localhost:3000/admin')
    await expect(page).toHaveURL('http://localhost:3000/admin')
    const dashboardArtifact = page.locator('span[title="Dashboard"]').first()
    await expect(dashboardArtifact).toBeVisible()
  })

  test('can navigate to list view', async () => {
    await page.goto('http://localhost:3000/admin/collections/users')
    await expect(page).toHaveURL(/\/admin\/collections\/users(\?|$)/)
    const listViewArtifact = page.locator('h1', { hasText: 'Users' }).first()
    await expect(listViewArtifact).toBeVisible()
  })

  test('can navigate to edit view', async () => {
    await page.goto('http://localhost:3000/admin/collections/users/create')
    await expect(page).toHaveURL(/\/admin\/collections\/users\/[a-zA-Z0-9-_]+/)
    const editViewArtifact = page.locator('input[name="email"]')
    await expect(editViewArtifact).toBeVisible()
  })
})
