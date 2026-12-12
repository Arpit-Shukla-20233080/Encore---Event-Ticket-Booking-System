import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/config', (route) =>
    route.fulfill({ json: { demo: true, model: false } }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore attendee demo' }).click()
  await page.getByRole('link', { name: 'Ask Encore' }).click()
  await page.getByLabel('Your question').fill('music events near me')
})

test('Ask Encore shows the closest available music first and links to the event', async ({
  page,
  context,
}) => {
  await context.setGeolocation({ latitude: 12.9341, longitude: 77.6129 })
  await context.grantPermissions(['geolocation'])
  await page.getByRole('button', { name: 'Ask Encore', exact: true }).click()
  const nearest = page.locator('section[aria-live] a').first()
  await expect(nearest).toContainText(/Monsoon Brass Club.*Koramangala.*0\.0 km away/)
  await nearest.click()
  await expect(page.getByRole('heading', { name: /Monsoon Brass Club/ })).toBeVisible()
})

test('Ask Encore offers a neighborhood when the browser denies location', async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', {
      value: (_success: PositionCallback, denied: PositionErrorCallback) =>
        denied({ code: 1, message: 'Permission denied' } as GeolocationPositionError),
    })
  })
  await page.getByRole('button', { name: 'Ask Encore', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Location is unavailable')
  await expect(page.locator('section[aria-live] a').first()).toBeVisible()
  await page.getByRole('combobox', { name: 'Neighborhood' }).selectOption('Whitefield')
  await expect(page.getByRole('heading', { name: 'Available events in Whitefield.' })).toBeVisible()
  await expect(page.locator('section[aria-live] a').first()).toContainText('Windmills')
})
