const { execFileSync } = require('node:child_process')
const { expect, test } = require('../../web/node_modules/@playwright/test')
const { AxeBuilder } = require('../../web/node_modules/@axe-core/playwright')

test('container onboarding, tools, approvals, RTL, persistence and provider failure', async ({ page }) => {
  const api = page.request
  const send = async (prompt) => {
    const composer = page.locator('textarea')
    await composer.fill(prompt)
    await composer.press('Enter')
  }
  const mailbox = async (folder) => {
    const result = await api.post('/mcp', {
      headers: { authorization: 'Bearer synthetic-mcp', accept: 'application/json, text/event-stream' },
      data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_messages', arguments: { folder } } },
    })
    const raw = await result.text()
    const json = JSON.parse(raw.startsWith('{') ? raw : raw.split('\n').find((line) => line.startsWith('data: ')).slice(6))
    return json.result.structuredContent.items
  }

  await page.goto('/setup')
  await page.getByLabel('New password').fill('synthetic-admin-password')
  await page.getByLabel('Confirm password').fill('synthetic-admin-password')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: /skip/i }).click()
  await page.getByLabel('Name', { exact: true }).fill('Integration stub')
  await page.getByLabel('Base URL').fill('http://stub:8080/v1')
  await page.getByLabel(/API key/i).fill('synthetic-provider-key')
  await page.getByRole('button', { name: 'Save provider' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Start chatting' }).click()
  const [provider] = await (await api.get('/api/providers')).json()
  expect((await api.patch(`/api/providers/${provider.id}`, { data: { default_model: 'integration-model' } })).ok()).toBe(true)
  const settings = await (await api.get('/api/settings')).json()
  expect((await api.put('/api/mailbox', { data: {
    server: 'mail.example.test', email: 'demo@example.test', username: 'demo', password: 'synthetic-mailbox-password',
  } })).ok()).toBe(true)
  expect((await api.put('/api/settings', { data: { ...settings, default_provider_id: provider.id, default_model: 'integration-model' } })).ok()).toBe(true)
  await page.reload()

  await send('Summarize my unread mail')
  await expect(page.getByText('Synthetic mailbox summary complete.')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText(/Messages|Message details/).first()).toBeVisible()
  await send('Draft a reply')
  await expect(page.getByText('NOT SENT', { exact: true })).toBeVisible()
  await expect(page.getByText('Saved to Drafts, not sent.')).toBeVisible()
  expect((await mailbox('drafts')).length).toBeGreaterThan(0)
  const [target] = await mailbox('inbox')
  await send('Delete this message')
  await page.getByRole('button', { name: 'Decline' }).click()
  await expect(page.getByText('Delete decision recorded.')).toHaveCount(1)
  expect((await mailbox('inbox')).some((item) => item.handle === target.handle)).toBe(true)
  await send('Delete this message now')
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(page.getByText('Delete decision recorded.')).toHaveCount(2)
  expect((await mailbox('deleted')).some((item) => item.handle === target.handle)).toBe(true)

  await page.getByRole('button', { name: 'فا', exact: true }).click()
  await send('خلاصه ایمیل‌های این هفته')
  await expect(page.getByText('خلاصه ایمیل‌های آزمایشی')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  if (process.env.E2E_CONTAINER) {
    const container = process.env.E2E_CONTAINER
    expect(execFileSync('docker', ['exec', container, 'python', '-c',
      "from pathlib import Path; print(any(b'synthetic-provider-key' in p.read_bytes() for p in Path('/data').glob('app.db*')))",
    ]).toString().trim()).toBe('False')
    // Recreate with the same volume and origin. Docker may reassign an ephemeral port on restart.
    execFileSync('docker', ['stop', container])
    execFileSync('docker', ['rm', container])
    execFileSync('docker', ['run', '-d', '--name', container, '--network', process.env.E2E_NETWORK,
      '-p', `${new URL(process.env.E2E_URL).host}:8000`, '-e', 'OUTLOOK_TOOLS_BACKEND=fake',
      '-e', 'MCP_BEARER_TOKEN=synthetic-mcp', '-v', `${process.env.E2E_NETWORK}-data:/data`, process.env.E2E_IMAGE])
    await expect.poll(async () => {
      const response = await fetch(`${process.env.E2E_URL}/api/health`).catch(() => null)
      return response?.status
    }, { timeout: 30_000 }).toBe(200)
  }
  await page.reload()
  await expect(page.getByText('خلاصه ایمیل‌های آزمایشی')).toBeVisible()
  expect(await (await api.get('/api/mailbox')).json()).toMatchObject({
    configured: true, server: 'mail.example.test', has_password: true,
  })
  expect(await (await api.post(`/api/providers/${provider.id}/test`)).json()).toMatchObject({ ok: true })
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await send('Force provider failure')
  await expect.poll(async () => (await (await api.get('/api/providers')).json())[0].status).toBe('needs_auth')
})
