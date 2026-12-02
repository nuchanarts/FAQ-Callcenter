// `npm run test:e2e`: production build with the E2E environment, then Playwright.
// One script so it works the same in PowerShell, cmd and bash (no inline VAR=value).
// Extra arguments go to Playwright, e.g. `npm run test:e2e -- e2e/report.spec.ts`.
import { spawnSync } from "node:child_process";
import { E2E_ENV } from "../e2e/env.ts";

const env = { ...process.env, ...E2E_ENV };

function run(cmd: string, args: string[]): void {
  const result = spawnSync(cmd, args, {
    stdio: "inherit",
    env,
    shell: process.platform === "win32",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run("npm", ["run", "build"]);
run("npx", ["playwright", "test", ...process.argv.slice(2)]);
