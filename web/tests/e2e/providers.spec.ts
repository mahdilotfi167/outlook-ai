import { expect, test } from '@playwright/test'
import { resetMock } from './helpers'

test.describe('providers', () => {
  test('adds an OpenAI-compatible provider and lists it', async ({ page }) => {
    await resetMock(page)
    await page.goto('/settings/providers/new/openai_compatible')
    await page.getByLabel('Name').fill('Lab gateway')
    await page.getByLabel('Base URL').fill('https://llm.internal.example/v1')
    await page.getByRole('button', { name: 'Save provider' }).click()
    await expect(page.getByText('Saved').first()).toBeVisible()

    await page.getByRole('link', { name: 'Back to providers' }).click()
    await expect(page.getByRole('heading', { name: 'Lab gateway' })).toBeVisible()
    await expect(page.getByText('https://llm.internal.example/v1')).toBeVisible()
  })

  test('the Codex paste flow explains an invalid callback URL', async ({ page }) => {
    await resetMock(page)
    await page.goto('/settings/providers/new/codex_subscription')
    await page.getByRole('button', { name: 'Open sign-in' }).click()
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByLabel('Address from the browser').fill('not-a-url')
    await page.getByRole('button', { name: 'Finish' }).click()
    await expect(page.getByText(/doesn't look like the address/)).toBeVisible()
  })

  test('mailbox test explains a rejected password and locks the button', async ({ page }) => {
    await resetMock(page)
    await page.goto('/settings/mailbox')
    await page.getByLabel('Email address').fill('wrong@bluteam.ir')
    await page.getByRole('button', { name: 'Test connection' }).click()
    await expect(page.getByText(/Exchange rejected the username or password/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Test connection' })).toBeDisabled()
  })
})
