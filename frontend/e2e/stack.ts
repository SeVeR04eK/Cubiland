import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url));
const FILES = ['--file', 'docker-compose.prod.yml', '--file', 'docker-compose.e2e.yml'];
// Said here too, because a COMPOSE_PROJECT_NAME of the terminal has priority over the
// name in the file, and the cleanup would delete the volumes of that project.
const PROJECT = ['--project-name', 'cubiland-e2e'];
// Instead of the .env of a server. The stack is reachable only from this computer.
const SETTINGS = {
  DOMAIN: 'localhost',
  OPERATOR_NAME: 'Browser tests',
  CONTACT_EMAIL: 'e2e@example.test',
  POSTGRES_PASSWORD: 'e2e',
  RABBITMQ_PASSWORD: 'e2e',
};

/** Runs a Docker Compose command on the stack of the browser tests. */
function compose(...args: string[]): string {
  return execFileSync('docker', ['compose', ...PROJECT, ...FILES, ...args], {
    cwd: REPOSITORY,
    env: { ...process.env, ...SETTINGS },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

/** Playwright runs this before all tests, and what it returns after them. */
export default function startStack() {
  const remove = () => void compose('down', '--volumes', '--remove-orphans');
  // An interrupted run leaves its database behind.
  remove();
  compose('build', 'api', 'nginx');
  compose('up', '--detach', '--wait', 'api', 'nginx');
  compose('exec', '-T', 'api', 'alembic', 'upgrade', 'head');
  return remove;
}

/** Returns the path of the link in the latest email to this address. */
export function emailedPath(address: string, page: 'verify-email' | 'reset-password'): string {
  // Emails that are not sent within a request wait for Celery, which does not run here.
  const sentNow = compose('exec', '-T', 'api', 'python', 'scripts/retry_email_outbox.py');
  const emails = (compose('logs', '--no-log-prefix', 'api') + sentNow).split(`To: ${address}\n`);
  const link = emails.at(-1)?.match(new RegExp(`https://localhost:8443(/${page}\\?token=\\S+)`));
  if (emails.length < 2 || !link) throw new Error(`No link to ${page} was sent to ${address}.`);
  return link[1];
}
