import { spawnSync } from 'child_process';
import { assertAllowedHost } from '../src/config/security-allowlist';

interface CliArgs {
  url: string;
  mission: string;
  time: string;
  workers: string;
}

const fail = (message: string): never => {
  process.stderr.write(`explore: ${message}\n`);
  process.exit(1);
};

const parseArgs = (argv: string[]): CliArgs => {
  const values = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i] ?? '';
    if (!token.startsWith('--')) continue;
    const eq = token.indexOf('=');
    if (eq > 0) {
      values.set(token.slice(2, eq), token.slice(eq + 1));
    } else {
      const value = argv[i + 1];
      if (value !== undefined && !value.startsWith('--')) {
        values.set(token.slice(2), value);
        i += 1;
      } else {
        values.set(token.slice(2), '');
      }
    }
  }
  const url = (values.get('url') ?? '').trim();
  if (url.length === 0) fail('missing required --url <target>');
  return {
    url,
    mission: values.get('mission') ?? 'p1',
    time: values.get('time') ?? '10m',
    workers: values.get('workers') ?? '1',
  };
};

const commandExists = (binary: string): boolean => {
  const probe = spawnSync('sh', ['-c', 'command -v "$0"', binary], { encoding: 'utf8' });
  return probe.status === 0;
};

const main = (): void => {
  const args = parseArgs(process.argv.slice(2));

  process.stdout.write('[1/3] Validate target against the security allow-list\n');
  try {
    assertAllowedHost(args.url);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`REFUSED: ${message}\n`);
    process.exit(1);
  }
  process.stdout.write(`allowed: ${args.url}\n`);

  process.stdout.write('[2/3] Check that the Hercules CLI is installed\n');
  if (!commandExists('hercules')) {
    fail(
      'the "hercules" CLI is not on PATH. This wraps a local, standalone install of ' +
        'test-zeus-ai/testzeus-hercules (Apache-2.0); it is not part of this repo and not run ' +
        'in CI. Install it in its own virtualenv and activate that before running this script. ' +
        'It also needs a running local model server; see `hercules doctor`.',
    );
  }

  const hostname = new URL(args.url).hostname;
  process.stdout.write(
    `[3/3] Explore ${args.url} for ${args.time} with ${args.workers} worker(s), mission "${args.mission}"\n`,
  );
  const result = spawnSync(
    'hercules',
    [
      'explore',
      'start',
      '--base-url',
      args.url,
      '--mission',
      args.mission,
      '-t',
      args.time,
      '-w',
      args.workers,
      '--allow-hosts',
      hostname,
      // Both allow-listed hosts are public demo/practice sites published specifically to be
      // tested against (same basis as the rest of this repo's security suite), so this is a
      // real authorization, not a false ownership claim.
      '--i-own-this-environment',
      '--yes',
    ],
    { stdio: 'inherit' },
  );
  process.exit(result.status ?? 1);
};

main();
