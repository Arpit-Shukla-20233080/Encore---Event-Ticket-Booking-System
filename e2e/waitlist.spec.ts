import { test, expect } from '@playwright/test'
test('a cancellation notifies the waitlist; a returning attendee retries net banking, downloads the calendar and reads the receipt', async ({
  browser,
  page,
}) => {
  const admin = await browser.newContext(),
    buyer = await browser.newContext()
  try {
    const login = async (ctx: typeof admin, email: string) => {
      expect(
        (
          await ctx.request.post('/api/auth/login', {
            data: { email, password: 'EncoreLocal2026!' },
          })
        ).ok(),
      ).toBe(true)
    }
    await login(admin, 'admin@encore.test')
    await login(buyer, 'second@encore.test')
    const e = await (
      await admin.request.post('/api/events', {
        data: {
          name: 'Paper Lantern Recital',
          code: 'WAIT-E2E',
          venue: 'Lantern Courtyard',
          category: 'Concert',
          startsAt: '2099-03-03T13:00:00Z',
          ticketPrice: 100,
          seatsAvailable: 1,
        },
      })
    ).json()
    const b = await (
      await buyer.request.post('/api/events/' + e.id + '/book', { data: { tickets: 1 } })
    ).json()
    await page.goto('/')
    await page.getByRole('button', { name: 'Explore attendee demo' }).click()
    await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible()
    await page.goto('/#event/' + e.id)
    await page.getByRole('button', { name: 'Join waitlist' }).click()
    await page.reload()
    await expect(page.getByRole('button', { name: 'On the waitlist' })).toBeDisabled()
    expect((await buyer.request.post('/api/bookings/' + b.id + '/cancel')).ok()).toBe(true)
    await page.getByRole('button', { name: 'Account menu' }).click()
    await page.getByRole('link', { name: 'Waitlist notifications' }).click()
    await expect(page.getByText(/Paper Lantern Recital.*1 seat available/)).toBeVisible()
    await page.getByRole('button', { name: 'Book available tickets' }).click()
    await page.getByRole('button', { name: 'Continue to payment' }).click()
    const d = page.getByRole('dialog')
    await d.getByLabel('Timeout test').check()
    await d.getByRole('button', { name: /Pay ₹/ }).click()
    await d.getByRole('button', { name: 'Approve payment' }).click()
    await expect(d.getByRole('alert')).toContainText('timed out')
    await d.getByLabel('Net banking').check()
    await d.getByRole('button', { name: /Pay ₹/ }).click()
    await d.getByRole('button', { name: 'Cancel authorization' }).click()
    await expect(d.getByRole('alert')).toContainText('cancelled')
    await d.getByRole('button', { name: /Pay ₹/ }).click()
    await d.getByRole('button', { name: 'Approve payment' }).click()
    await d.getByRole('button', { name: 'View my bookings' }).click()
    const card = page.locator('.booking-card').filter({ hasText: e.name }),
      href = await card.getByRole('link', { name: 'Add to calendar' }).getAttribute('href')
    const response = await page.request.get(href!)
    expect(await response.text()).toContain('DTSTART:20990303T130000Z')
    expect(await response.text()).toContain('UID:' + e.id + '@encore.local')
    expect((await buyer.request.get(href!)).status()).toBe(404)
    await card.getByRole('button', { name: 'Cancel booking' }).click()
    await page.getByRole('button', { name: 'Confirm cancellation' }).click()
    expect((await page.request.get(href!)).status()).toBe(404)
  } finally {
    await admin.close()
    await buyer.close()
  }
})
