import type { Page } from '@playwright/test'

/** Sets the mock store's seed mode before the app boots. Caller navigates next. */
export async function resetMock(page: Page, mode: 'fresh' | 'ready' = 'ready') {
  await page.addInitScript((nextMode) => {
    sessionStorage.setItem('__mock_mode', nextMode)
  }, mode)
}

export async function sendChat(page: Page, text: string) {
  const textarea = page.locator('textarea')
  await textarea.fill(text)
  await textarea.press('Enter')
  await page.waitForURL(/\/c\//, { timeout: 20_000 })
}
