import { execFileSync } from 'child_process';
import * as path from 'path';

const REPO_ROOT = path.resolve(__dirname, '..');
const COMPOSE_FILE = path.join(REPO_ROOT, 'docker-compose.test.yml');

/**
 * Tear the test stack down, unless the caller has set E2E_KEEP_STACK=1
 * (useful while iterating on a single failing spec locally).
 */
export default async function globalTeardown() {
  if (process.env.E2E_KEEP_STACK === '1') {
    console.log('[e2e] E2E_KEEP_STACK=1 — leaving the test stack running.');
    return;
  }
  if (process.env.E2E_SKIP_STACK === '1') {
    console.log('[e2e] E2E_SKIP_STACK=1 — not tearing down externally-managed stack.');
    return;
  }
  console.log('[e2e] Tearing down docker-compose.test.yml…');
  try {
    execFileSync('docker', ['compose', '-f', COMPOSE_FILE, 'down', '-v'], {
      stdio: 'inherit',
      cwd: REPO_ROOT,
    });
  } catch (err) {
    // Don't fail the whole run for a teardown hiccup — just warn.
    console.warn(
      `[e2e] docker compose down failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}
