import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('fixture-only dashboard is readable, accessible and safely handles evidence/control flows', async ({ page, context }, testInfo) => {
  const unexpectedApi: string[] = []
  const errors: string[] = []
  // Defense in depth: a browser test can never reach a real proxied API/automation.
  await context.route((url) => url.pathname.startsWith('/api/'), async (route) => { unexpectedApi.push(route.request().url()); await route.abort() })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByText('Demo — no backend controls.')).toBeVisible()
  await page.getByLabel('Username', { exact: true }).fill('operator')
  await page.getByLabel('Password', { exact: true }).fill('fixture-only-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('table', { name: 'Queued jobs' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('overview.png'), fullPage: true })

  await page.getByRole('link', { name: 'Jobs', exact: true }).click()
  await expect(page.getByRole('table', { name: 'Job history' })).toBeVisible()
  await page.getByRole('link', { name: 'Job #7', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Publication evidence', exact: true }).getByText('verified', { exact: true })).toBeVisible()
  await expect(page.getByText('canceled', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'View Browser failure screenshot', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Confidential PNG evidence' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Browser failure screenshot' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Fetch confidential PNG', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Browser failure screenshot' })).toBeVisible()
  expect(await page.getByRole('img', { name: 'Browser failure screenshot' }).evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(1)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.screenshot({ path: testInfo.outputPath('job-evidence.png'), fullPage: true })

  await page.getByRole('link', { name: 'Overview', exact: true }).click()
  const start = page.getByRole('region', { name: 'Manual start', exact: true })
  await start.getByRole('combobox', { name: 'Project', exact: true }).selectOption('123')
  await start.getByLabel('Resource number (IID)').fill('45')
  await start.getByRole('button', { name: 'Review start' }).click()
  await page.getByRole('button', { name: 'Queue work', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Recorded action result' }).getByText('queued', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Linked job' }).getByText('queued', { exact: true })).toBeVisible()

  await page.getByLabel('Fixture scenario').selectOption('disconnected')
  await expect(page.getByText(/Session connection stale \/ disconnected/)).toBeVisible()
  await page.getByLabel('Fixture scenario').selectOption('connected')
  await expect(page.getByText(/Session connection stale \/ disconnected/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Log out', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sign in to Autofix' })).toBeVisible()
  expect(unexpectedApi).toEqual([])
  expect(errors).toEqual([])
})
