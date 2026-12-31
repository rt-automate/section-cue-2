import { defineConfig } from '@playwright/test'

const server = (port: number, extra = '') => ({
  command: `npx wrangler dev --port ${port} --inspector-port ${port + 1000} --persist-to .wrangler/e2e-${port} ${extra}`,
  url: `http://localhost:${port}/`,
  reuseExistingServer: false,
  timeout: 60_000,
})

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  workers: 3,
  fullyParallel: true,
  use: { baseURL: 'http://localhost:8790', viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true },
  // The second server expires rooms after 3 seconds.
  webServer: [server(8790), server(8791, '--var ROOM_TTL_MS:3000')],
})
