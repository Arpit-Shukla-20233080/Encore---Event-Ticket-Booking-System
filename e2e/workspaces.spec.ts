import { expect, test } from '@playwright/test'

test('organizer sign-in preserves a report link and other tabs follow account changes', async ({
  page,
  context,
}) => {
  await page.goto('/#organizer/reports')
  await expect(page.getByRole('heading', { name: 'Sign in to Organizer Studio' })).toBeVisible()
  await page.getByLabel('Email address').fill('second@encore.test')
  await page.getByLabel('Password', { exact: true }).fill('EncoreLocal2026!')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('banner')).toContainText('City Commons')
  await expect(page.getByRole('link', { name: 'Sales reports', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  const other = await context.newPage()
  await other.goto('/')
  await expect(other.getByRole('banner')).toContainText('City Commons')
  await page.getByRole('button', { name: /Account menu/ }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(other.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Attendee sign-in' }).click()
  await page.getByRole('button', { name: 'Explore attendee demo' }).click()
  await expect(other.getByRole('banner')).toContainText('Attendee')
})

test('the owner stays in Studio across navigation, refresh and account settings, and can explicitly open personal tickets', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore organizer demo' }).click()
  const header = page.getByRole('banner')
  await expect(header).toContainText('Organizer Studio')
  await expect(header).toContainText('District Stage')
  await expect(header).toContainText('Owner')
  await expect(page.getByRole('link', { name: 'Discover', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Ask Encore', exact: true }).click()
  await page.reload()
  await expect(page).toHaveURL(/#organizer\/help$/)
  await expect(header).toContainText('District Stage')
  await page.getByRole('button', { name: /Account menu/ }).click()
  await page.getByRole('link', { name: 'Account settings' }).click()
  await expect(page.getByRole('heading', { name: 'Account settings' })).toBeVisible()
  await expect(page.getByLabel('Maximum ticket budget')).toHaveCount(0)
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByRole('status')).toContainText('Profile saved')
  await page.getByRole('button', { name: /Account menu/ }).click()
  await page.getByRole('link', { name: 'Switch to attendee view' }).click()
  await expect(header).toContainText('Attendee')
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible()
  await page.goBack()
  await expect(header).toContainText('Owner')
  await expect(page.getByRole('heading', { name: 'Account settings' })).toBeVisible()
})

test('door staff and attendees see their own workspace and explicit feedback for unavailable organizer links', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByLabel('Organization workspace').selectOption('staff')
  await expect(page.getByRole('banner')).toContainText('Door staff')
  await expect(page.getByRole('heading', { name: 'Guest list' })).toBeVisible()
  await page.goto('/#organizer/reports')
  await expect(page.getByRole('heading', { name: 'Workspace access required' })).toBeVisible()
  await page.getByRole('button', { name: /Account menu/ }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('link', { name: 'Attendee sign-in' }).click()
  await page.getByRole('button', { name: 'Explore attendee demo' }).click()
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible()
  await page.goto('/#organizer/reports')
  await expect(page.getByRole('banner')).toContainText('Attendee')
  await expect(page.getByRole('heading', { name: 'Workspace access required' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Organizer workspace' })).toHaveCount(0)
})
