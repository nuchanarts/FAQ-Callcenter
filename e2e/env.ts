/**
 * Environment for the E2E build and servers. Production builds refuse to start without
 * DATA_BACKEND and a real SESSION_SECRET (src/lib/config.ts), so the test build gets these.
 * Test-only values: never use this secret anywhere else.
 */
export const E2E_ENV = {
  DATA_BACKEND: "memory",
  SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-123456",
  ALLOW_DEMO_ADMINS: "true",
} as const;
