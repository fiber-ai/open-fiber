import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.PORT ?? "3000";
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 4 : undefined,
  reporter: [
    ["html", { open: "never" }],
    ["list"],
  ],
  globalSetup: "./e2e/global-setup.ts",
  timeout: 60_000,
  use: {
    baseURL: BASE_URL,
    // Traces record request headers (the fiber-api-key cookie) and typed
    // input (the /setup form), so a trace contains the real API key. In CI
    // tracing stays off so no recording of the key can ever be produced —
    // this is the safeguard behind the "no artifact uploads" rule in
    // .github/workflows/e2e.yml (pentest PF-10 / FIB-23369). Locally,
    // retain-on-failure traces never leave your machine.
    trace: process.env.CI ? "off" : "retain-on-failure",
    screenshot: "only-on-failure",
    storageState: "e2e/.auth/storageState.json",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /auth\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // auth.spec.ts drives the real /setup login flow and must start with a clean,
      // unauthenticated context rather than the shared storageState.
      name: "unauthenticated",
      testMatch: /auth\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: { cookies: [], origins: [] } },
    },
  ],
  webServer: {
    command: "npm run build && npm run start",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
