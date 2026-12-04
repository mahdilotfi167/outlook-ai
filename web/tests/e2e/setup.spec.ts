import { expect, test } from '@playwright/test'
import { resetMock } from './helpers'

test.describe('first run', () => {
  test('a new user completes setup and lands in an empty chat', async ({ page }) => {
    await resetMock(page, 'fresh')
    await page.goto('/setup')

    await expect(page.getByRole('heading', { name: 'Set up your assistant' })).toBeVisible()
    await expect(page.getByText('Step 1 of 3')).toBeVisible()

    await page.getByLabel('New password').fill('correct-horse-battery')
    await page.getByLabel('Confirm password').fill('correct-horse-battery')
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page.getByText('Connect your mailbox')).toBeVisible()
    await page.getByLabel('Email address').fill('you@bluteam.ir')
    await page.getByLabel('Username').fill('you@bluteam.ir')
    await page.locator('input[type=password]').last().fill('mailpass123')
    await page.getByRole('button', { name: 'Test connection' }).click()
    await expect(page.getByText(/Connected as Ali Rezaei/)).toBeVisible()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page.getByText('Choose a model provider')).toBeVisible()
    await page.getByLabel('Name').fill('Work gateway')
    await page.getByLabel('Base URL').fill('https://llm.bluteam.ir/v1')
    await page.getByRole('button', { name: 'Save provider' }).click()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page.getByRole('heading', { name: "You're all set" })).toBeVisible()
    await expect(page.getByText('READY')).toBeVisible()
    await page.getByRole('button', { name: 'Start chatting' }).click()

    await expect(page.getByRole('heading', { name: 'What can I do with your mail?' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Message the assistant' })).toBeDisabled()
  })

  test('login rejects a wrong password and keeps the field focused', async ({ page }) => {
    await resetMock(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Sign out' }).click()
    await page.waitForURL(/\/login/)
    const password = page.getByLabel('Password', { exact: true })
    await password.fill('the-wrong-password')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByText("That password doesn't match.")).toBeVisible()
    await expect(password).toBeFocused()

    await password.fill('password123')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'What can I do with your mail?' })).toBeVisible()
  })
})
