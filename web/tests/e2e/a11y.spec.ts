import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { resetMock } from './helpers'

const routes = [
  '/',
  '/c/c_seed_q3',
  '/settings/providers',
  '/settings/mailbox',
  '/settings/tools',
  '/settings/appearance',
] as const

test.describe('accessibility', () => {
  for (const theme of ['light', 'dark'] as const) {
    for (const lang of ['en', 'fa'] as const) {
      for (const route of routes) {
        test(`${route} ${theme} ${lang} has no serious or critical axe violations`, async ({ page }) => {
          await resetMock(page)
          await page.addInitScript(
            ({ nextTheme, nextLang }) => {
              localStorage.setItem('ui.theme', nextTheme)
              localStorage.setItem('ui.lang', nextLang)
            },
            { nextTheme: theme, nextLang: lang },
          )
          await page.goto(route)
          await expect(page.locator('main h1, main h2').first()).toBeVisible({ timeout: 15_000 })
          const results = await new AxeBuilder({ page }).analyze()
          const serious = results.violations.filter(
            (violation) => violation.impact === 'serious' || violation.impact === 'critical',
          )
          expect(serious, serious.map((violation) => `${violation.id}: ${violation.help}`).join('\n')).toEqual([])
        })
      }
    }
  }
})
