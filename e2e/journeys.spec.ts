import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
const shots = process.env.ENCORE_SCREENSHOTS === '1'
async function picture(page: Page, name: string) {
  if (shots) {
    mkdirSync('docs/screenshots', { recursive: true })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({
      path: 'docs/screenshots/' + name + '.jpg',
      quality: 84,
      fullPage: false,
    })
  }
}
async function demo(page: Page, role: 'attendee' | 'organizer' = 'attendee') {
  await page.goto('/')
  if (role === 'organizer') await page.getByLabel('Organization workspace').selectOption('admin')
  else await page.getByRole('button', { name: 'Explore attendee demo' }).click()
  await expect(
    page.getByRole('heading', {
      name: role === 'organizer' ? 'Sales overview' : 'Upcoming events',
    }),
  ).toBeVisible()
}

test('registration, logout and password login survive a reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  const email = 'new-' + Date.now() + '@example.test'
  await page.getByLabel('Full name').fill('Casey Lee')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('ten character passphrase')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('ten character passphrase')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible()
})

test('discover, filter, book two tickets and return them through My bookings', async ({ page }) => {
  await demo(page)
  await expect(page.locator('article.event-card')).toHaveCount(
    (await (await page.request.get('/api/events')).json()).length,
  )
  await picture(page, 'discover')
  await expect(page.getByRole('button', { name: 'Sold out', exact: true }).first()).toBeDisabled()
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await page.getByLabel('Maximum price').fill('600')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page.locator('article.event-card')).toHaveCount(
    (await (await page.request.get('/api/events/search?maxPrice=600')).json()).length,
  )
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await page.getByRole('searchbox', { name: 'Search events' }).fill('The Jazz Assembly')
  await expect(page.locator('article.event-card')).toHaveCount(1)
  const card = page.locator('article.event-card').filter({ hasText: 'The Jazz Assembly' })
  await card.getByRole('button', { name: 'Book tickets' }).click()
  await page.getByRole('button', { name: 'Add one ticket' }).click()
  await expect(page.getByRole('dialog')).toContainText('1,500')
  await picture(page, 'checkout')
  await page.getByRole('button', { name: 'Continue to payment' }).click()
  await page.getByRole('button', { name: /Pay \u20b9/ }).click()
  await page.getByRole('button', { name: 'Approve payment' }).click()
  await expect(page.getByRole('heading', { name: 'You’re on the list.' })).toBeVisible()
  await page.getByRole('button', { name: 'View my bookings' }).click()
  await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible()
  await expect(page.locator('.booking-card').first()).toContainText('Confirmed')
  await picture(page, 'bookings')
  await page.getByRole('button', { name: 'Cancel booking' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm cancellation' }).click()
  await expect(page.locator('.booking-card').first()).toContainText('Cancelled')
})

test('organizer creates, edits, replenishes and deletes an event', async ({ page }) => {
  await demo(page, 'organizer')
  await page.getByRole('link', { name: 'Organizer Studio home' }).click()
  await expect(page.getByRole('table')).toBeVisible()
  await picture(page, 'studio')
  await page.getByRole('link', { name: 'Event inventory', exact: true }).click()
  await expect(page.getByRole('table')).toBeVisible()
  await picture(page, 'organizer')
  await page.getByRole('button', { name: 'Add event' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Event name').fill('Sunset rehearsal')
  await form.getByLabel('Event code').fill('BROWSER-01')
  await form.getByLabel('Venue').fill('Studio 8')
  await form.getByLabel('Start time').fill('2099-05-01T18:30')
  await form.getByLabel('Ticket price').fill('125')
  await form.getByLabel('Seats available').fill('4')
  await form.getByRole('button', { name: 'Save event' }).click()
  const row = page.getByRole('row').filter({ hasText: 'Sunset rehearsal' })
  await row.getByRole('button', { name: 'Edit event' }).click()
  await form.getByLabel('Event name').fill('Sunset rehearsal II')
  await form.getByRole('button', { name: 'Save event' }).click()
  await row.getByRole('button', { name: 'Add seats' }).click()
  await form.getByLabel('Additional seats').fill('3')
  await form.getByRole('button', { name: 'Add seats' }).click()
  await expect(row.getByRole('cell', { name: '7', exact: true })).toBeVisible()
  await row.getByRole('button', { name: 'Delete event' }).click()
  await form.getByRole('button', { name: 'Delete event' }).click()
  await expect(row).toHaveCount(0)
})

test('mobile layout fits the screen and an empty search can be cleared', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await picture(page, 'sign-in-mobile')
  await demo(page)
  await picture(page, 'discover-mobile')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('searchbox', { name: 'Search events' }).fill('no such concert')
  await expect(page.getByRole('heading', { name: 'No events found' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).first().click()
  await expect(page.locator('article.event-card')).toHaveCount(
    (await (await page.request.get('/api/events')).json()).length,
  )
})

test('a lost checkout response can be recovered after all available seats were sold', async ({
  page,
}) => {
  await demo(page, 'organizer')
  const response = await page.request.post('/api/events', {
    data: {
      code: 'RECOVER-01',
      name: 'One-seat recital',
      category: 'Music',
      venue: 'Studio 7',
      startsAt: '2099-05-01T12:00:00Z',
      seatsAvailable: 1,
      ticketPrice: 99,
    },
  })
  expect(response.status()).toBe(201)
  const event = await response.json()
  await page.getByRole('button', { name: /Account menu/ }).click()
  await page.getByRole('link', { name: 'Switch to attendee view' }).click()
  await page.reload()
  const card = page.locator('article.event-card').filter({ hasText: event.name })
  await card.getByRole('button', { name: 'Book tickets' }).click()
  await page.route(
    '**/api/events/' + event.id + '/book',
    async (route) => {
      const committed = await route.fetch()
      expect(committed.status()).toBe(201)
      await route.abort('failed')
    },
    { times: 1 },
  )
  await page.getByRole('button', { name: 'Continue to payment' }).click()
  await page.getByRole('button', { name: /Pay \u20b9/ }).click()
  await page.getByRole('button', { name: 'Approve payment' }).click()
  await expect(page.getByRole('button', { name: 'Check booking status' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'You’re on the list.' })).toBeVisible()
  const mine = await (await page.request.get('/api/bookings/me')).json()
  expect(mine.filter((b: { event: { id: string } }) => b.event.id === event.id)).toHaveLength(1)
})
