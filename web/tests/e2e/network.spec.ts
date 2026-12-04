import { expect, test } from '@playwright/test'
import { resetMock } from './helpers'

test('never requests another origin', async ({ page }) => {
  const foreign: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith('http')) return
    const origin = new URL(url).origin
    const allowed = ['http://localhost:4317', 'http://localhost:5173', 'http://localhost:4173']
    if (!allowed.includes(origin)) foreign.push(url)
  })

  await resetMock(page)
  for (const route of ['/', '/c/c_seed_q3', '/settings/providers', '/settings/mailbox', '/settings/appearance']) {
    await page.goto(route)
    await page.waitForTimeout(300)
  }
  expect(foreign).toEqual([])
})
