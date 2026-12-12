import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
test('sign-in, discovery, keyboard checkout, demo payment and organizer overview pass automated WCAG A/AA checks', async ({
  page,
}) => {
  async function audit() {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      results.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
    ).toEqual([])
  }
  await page.goto('/')
  const enter = page.getByRole('button', { name: 'Explore organizer demo' })
  await expect(enter).toBeVisible()
  await audit()
  await enter.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: /Account menu/ }).click()
  await page.getByRole('link', { name: 'Switch to attendee view' }).click()
  await expect(page.locator('article.event-card')).toHaveCount(36)
  await audit()
  const opener = page.getByRole('button', { name: 'Get tickets' })
  await opener.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await audit()
  await page.getByRole('button', { name: 'Continue to payment' }).click()
  await expect(page.getByRole('heading', { name: 'Encore Pay' })).toBeVisible()
  await audit()
  await page.keyboard.press('Escape')
  await expect(opener).toBeFocused()
  await page.getByRole('button', { name: /Account menu/ }).click()
  await page.getByRole('link', { name: 'Switch to organizer studio' }).click()
  await expect(page.getByRole('table').first()).toBeVisible()
  await audit()
})
