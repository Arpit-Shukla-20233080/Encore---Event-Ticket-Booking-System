import { test, expect, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
async function enter(page: Page, organizer = false) {
  await page.goto('/')
  if (organizer) await page.getByLabel('Organization workspace').selectOption('admin')
  else await page.getByRole('button', { name: 'Explore attendee demo' }).click()
  await expect(
    page.getByRole('heading', { name: organizer ? 'Sales overview' : 'Upcoming events' }),
  ).toBeVisible()
}
async function shot(page: Page, name: string) {
  if (process.env.ENCORE_SCREENSHOTS === '1') {
    mkdirSync('docs/screenshots', { recursive: true })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: 'docs/screenshots/' + name + '.jpg', quality: 85 })
  }
}
test('an attendee redeems a coupon, retries a declined instrument, pays with UPI and sees the refund', async ({
  page,
}) => {
  await enter(page)
  await page.getByRole('button', { name: 'Get tickets', exact: true }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('button', { name: /ENCORE10/ }).click()
  await expect(d).toContainText('₹899.10')
  await d.getByRole('button', { name: 'Continue to payment' }).click()
  await expect(d.getByRole('heading', { name: 'Encore Pay' })).toBeVisible()
  await d.getByLabel('Decline test card').check()
  await d.getByRole('button', { name: /Pay ₹/ }).click()
  await d.getByRole('button', { name: 'Approve payment' }).click()
  await expect(d.getByRole('alert')).toContainText('declined')
  await d.getByLabel('UPI', { exact: false }).check()
  await shot(page, 'gateway')
  await d.getByRole('button', { name: /Pay ₹/ }).click()
  await d.getByRole('button', { name: 'Approve payment' }).click()
  await d.getByRole('button', { name: 'View my bookings' }).click()
  const receipt = page.locator('.booking-card').first()
  await expect(receipt).toContainText('ENCORE10')
  await receipt.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('button', { name: 'Confirm cancellation' }).click()
  await expect(receipt).toContainText('Refunded')
})
test('interests, saved events and venue information survive navigation and reload', async ({
  page,
}) => {
  await enter(page)
  const card = page.locator('.event-card').filter({ hasText: 'City Stride 10K' })
  await card.getByRole('button', { name: 'Save City Stride 10K' }).click()
  await card.getByRole('button', { name: /Venue details/ }).click()
  await expect(page.getByRole('dialog')).toContainText('registration desk')
  await page.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('link', { name: 'For you', exact: true }).first().click()
  await page.getByRole('button', { name: 'Edit interests' }).click()
  await page.getByRole('checkbox', { name: 'Sports' }).check()
  await page.getByLabel('Maximum ticket price').fill('500')
  await page.getByRole('button', { name: 'Save preferences' }).click()
  await expect(page.getByText('Sports matches your interests').first()).toBeVisible()
  await shot(page, 'personalized')
  await page.reload()
  await expect(page.getByText('Sports matches your interests').first()).toBeVisible()
  await page.getByRole('button', { name: /Saved events/ }).click()
  await expect(page.locator('.event-card')).toHaveCount(1)
  await page.getByRole('button', { name: 'Unsave City Stride 10K' }).click()
  await expect(page.getByRole('heading', { name: 'No saved events yet' })).toBeVisible()
})

test('mobile organizer navigation and payment fit a 390px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enter(page, true)
  await page.getByRole('button', { name: /Account menu/ }).click()
  await page.getByRole('link', { name: 'Switch to attendee view' }).click()
  await page.getByRole('button', { name: 'Get tickets', exact: true }).click()
  await page.getByRole('button', { name: 'Continue to payment' }).click()
  await expect(page.getByRole('button', { name: /Pay ₹/ })).toBeVisible()
  expect(await page.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  )
  await page.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: /Account menu/ }).click()
  await page.getByRole('link', { name: 'Switch to organizer studio' }).click()
  await expect(page.getByRole('heading', { name: 'Sales overview' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: 'Workspace menu' }).click()
  await page.getByRole('link', { name: 'Venues', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Venue directory' })).toBeVisible()
})
test('organizer navigates studio, admits a guest, exports the list, publishes a guide and pauses an offer', async ({
  page,
}) => {
  await enter(page, true)
  await page.getByRole('link', { name: 'Encore Organizer Studio home', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sales overview' })).toBeVisible()
  await page.getByLabel('Activity period').selectOption('previous')
  await page.getByLabel('Activity period').selectOption('current')
  await page.getByRole('link', { name: 'Guest list', exact: true }).click()
  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name: 'Check in', exact: true }) })
    .first()
  await row.getByRole('button', { name: 'Check in', exact: true }).click()
  await expect(page.getByText('Checked in', { exact: true }).first()).toBeVisible()
  await shot(page, 'guest-list')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  expect((await download).suggestedFilename()).toMatch(/guests.*csv/)
  await page.getByRole('link', { name: 'Venues', exact: true }).click()
  await page
    .getByRole('button', { name: /Edit venue/ })
    .first()
    .click()
  await page.getByLabel('Arrival instructions').fill('Collect your pass at the south desk.')
  await page.getByRole('button', { name: 'Save venue' }).click()
  await expect(page.getByText('Collect your pass at the south desk.')).toBeVisible()
  await page.getByRole('link', { name: 'Promotions', exact: true }).click()
  await page.getByRole('button', { name: 'Create offer' }).click()
  await page.getByLabel('Coupon code').fill('STUDIO12')
  await page.getByLabel('Discount percentage').fill('12')
  await page.getByRole('button', { name: 'Publish offer' }).click()
  const promo = page.locator('.offer-card').filter({ hasText: 'STUDIO12' })
  await promo.getByRole('button', { name: 'Pause offer' }).click()
  await expect(promo).toContainText('Paused')
})
