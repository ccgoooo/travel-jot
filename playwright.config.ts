import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 180000,
  expect: { timeout: 12000 },
  reporter: 'line',
  use: {
    baseURL: 'http://127.0.0.1:4173/travel-jot/',
    channel: 'chrome',
    headless: true,
    viewport: { width: 390, height: 844 },
    locale: 'zh-CN',
    permissions: ['geolocation', 'clipboard-read', 'clipboard-write'],
    geolocation: { latitude: 31.24, longitude: 121.49 },
    launchOptions: {
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        '--autoplay-policy=no-user-gesture-required'
      ]
    },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://127.0.0.1:4173/travel-jot/',
    reuseExistingServer: true,
    timeout: 60000
  }
})
