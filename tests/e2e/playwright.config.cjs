const { defineConfig } = require('../../web/node_modules/@playwright/test')

module.exports = defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.cjs',
  workers: 1,
  timeout: 90_000,
  use: { baseURL: process.env.E2E_URL, trace: 'retain-on-failure', actionTimeout: 10_000 },
})
