import { expect, test } from '@playwright/test'
import { resetMock, sendChat } from './helpers'

test.describe('chat', () => {
  test('streams a search and a postmarked draft, and keeps the prefix out of the title', async ({ page }) => {
    await resetMock(page)
    await page.goto('/')
    await sendChat(page, '/s3 find the Q3 invoice and draft a reply')

    await expect(page.getByText("I'll search your inbox for the invoice reminder.")).toHaveCount(1, {
      timeout: 20_000,
    })
    await expect(page.getByRole('img', { name: /Draft, not sent/ })).toBeVisible()
    await expect(page.getByText('NOT SENT', { exact: true })).toBeVisible()
    await expect(page.getByText(/Saved to your Drafts folder/)).toBeVisible()
    await expect(page.getByRole('heading', { name: /find the Q3 invoice/ })).toBeVisible()

    const sidebar = page.getByRole('navigation', { name: 'Main navigation' })
    await expect(sidebar.getByText('/s3')).toHaveCount(0)
    await expect(page.getByText('20 messages')).toHaveCount(0)
    await expect(page.getByText('3 messages').first()).toBeVisible()
  })

  test('approval blocks the composer, resumes the stream and shows the approved postmark', async ({ page }) => {
    await resetMock(page)
    await page.goto('/')
    await sendChat(page, '/s4 delete the jira notifications')

    await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible({ timeout: 20_000 })
    const textarea = page.locator('textarea')
    await expect(textarea).toBeDisabled()
    await expect(page.getByText(/waiting for your approval/i)).toBeVisible()

    await page.getByRole('button', { name: 'Approve' }).click()
    await expect(page.getByText('3 changed, 0 failed')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('Approved')).toBeVisible()
    await expect(textarea).toBeEnabled()
  })

  test('declining leaves the mailbox unchanged', async ({ page }) => {
    await resetMock(page)
    await page.goto('/')
    await sendChat(page, '/s5 delete the jira notifications')
    await page.getByRole('button', { name: 'Decline' }).click()
    await expect(page.getByText('changed nothing')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('You declined this action.')).toBeVisible()
  })

  test('surfaces a provider auth failure as an inline retryable error', async ({ page }) => {
    await resetMock(page)
    await page.goto('/')
    await sendChat(page, '/s8 hello')
    await expect(page.getByText(/rejected the credentials/)).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('link', { name: 'Sign in again' })).toBeVisible()
    await expect(page.getByRole('alert').getByRole('button', { name: 'Retry' })).toBeVisible()
  })

  test('groups twelve tools and shows a summary row', async ({ page }) => {
    await resetMock(page)
    await page.goto('/')
    await sendChat(page, '/s9 check my folders')
    await expect(page.getByText('Used 12 tools')).toBeVisible({ timeout: 30_000 })
    await page.getByText('Used 12 tools').click()
    await expect(page.getByText('Folder list').or(page.getByText('Messages')).first()).toBeVisible()
  })

  test('renders Persian, mirrors the layout and keeps mixed bidi content readable', async ({ page }) => {
    await resetMock(page)
    await page.addInitScript(() => localStorage.setItem('ui.lang', 'fa'))
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByRole('heading', { name: 'با ایمیل‌هایتان چه کاری انجام دهم؟' })).toBeVisible()

    await sendChat(page, '/s2 خلاصه ایمیل‌های این هفته')
    await expect(page.getByText(/فاکتور سه‌ماههٔ سوم/)).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText(/148,500,000 IRR/)).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  })

  test('switches language and theme from the rail', async ({ page }) => {
    await resetMock(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'فا' }).click()
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await page.getByRole('button', { name: 'سیستم' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })
})
