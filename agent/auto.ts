import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { assertAllowedHost } from '../src/config/security-allowlist';
import { evaluateDraft, type GateResult } from './gate';
import { REPO_ROOT, threeGreen, type ThreeGreenResult } from './runtime';

interface CliArgs {
  url: string;
  goal: string;
  out: string;
}

interface Tooling {
  cli: string | null;
  cliResolvable: boolean;
  agentsDefined: boolean;
  available: boolean;
  missing: string[];
}

interface DraftOutcome {
  file: string;
  gate: GateResult;
  runtime: ThreeGreenResult | null;
  kept: boolean;
  healed: boolean;
}

const GENERATED_DIR = path.join(REPO_ROOT, 'agent', 'generated');
const DEFAULT_REPORT = path.join(REPO_ROOT, 'agent', 'report.md');

const stage = (index: number, title: string): void => {
  process.stdout.write(`\n[${index}/6] ${title}\n`);
};

const fail = (message: string): never => {
  process.stderr.write(`auto: ${message}\n`);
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
  const url = values.get('url') ?? '';
  const goal = values.get('goal') ?? '';
  if (url.trim().length === 0) fail('missing required --url <target>');
  if (goal.trim().length === 0) fail('missing required --goal "<goal>"');
  const out = values.get('out');
  return {
    url: url.trim(),
    goal: goal.trim(),
    out: out && out.length > 0 ? path.resolve(out) : DEFAULT_REPORT,
  };
};

const splitCommand = (command: string): string[] =>
  command
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

const commandExists = (binary: string): boolean => {
  if (binary.includes('/')) {
    try {
      fs.accessSync(binary, fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  }
  const probe = spawnSync('sh', ['-c', 'command -v "$0"', binary], { encoding: 'utf8' });
  return probe.status === 0;
};

const detectTooling = (): Tooling => {
  const cli = (process.env.AGENT_AI_CLI ?? '').trim();
  const cliParts = splitCommand(cli);
  const binary = cliParts[0] ?? '';
  const cliResolvable = binary.length > 0 && commandExists(binary);
  const agentDirs = [
    path.join(REPO_ROOT, '.github', 'agents'),
    path.join(REPO_ROOT, '.claude', 'agents'),
  ];
  const agentsDefined = agentDirs.some((dir) => {
    try {
      return fs.readdirSync(dir).some((entry) => /playwright-test/i.test(entry));
    } catch {
      return false;
    }
  });
  const missing: string[] = [];
  if (cli.length === 0) missing.push('AGENT_AI_CLI is not set');
  else if (!cliResolvable) missing.push(`AGENT_AI_CLI binary "${binary}" was not found`);
  if (!agentsDefined) {
    missing.push('no playwright-test agent definitions (run `npx playwright init-agents`)');
  }
  return {
    cli: cli.length > 0 ? cli : null,
    cliResolvable,
    agentsDefined,
    available: cli.length > 0 && cliResolvable && agentsDefined,
    missing,
  };
};

const listDrafts = (): string[] => {
  if (!fs.existsSync(GENERATED_DIR)) return [];
  const found: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.spec.ts')) found.push(full);
    }
  };
  walk(GENERATED_DIR);
  return found.sort();
};

const fingerprint = (files: string[]): Map<string, number> =>
  new Map(files.map((file) => [file, fs.statSync(file).mtimeMs]));

const invokeAi = (tooling: Tooling, prompt: string): boolean => {
  const parts = splitCommand(tooling.cli ?? '');
  const binary = parts[0];
  if (!binary) return false;
  const result = spawnSync(binary, [...parts.slice(1), prompt], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    timeout: 20 * 60 * 1000,
  });
  return result.status === 0 && !result.error;
};

const generationPrompt = (args: CliArgs): string =>
  [
    'Use the Playwright Test planner agent to explore the target, then the generator agent to write tests.',
    `Target: ${args.url}`,
    `Goal: ${args.goal}`,
    'Write every test as a *.spec.ts file under agent/generated/.',
    'Rules: role/test-id/label locators only, web-first assertions with await expect, no fixed waits, assert real behavior (text, URL, value, count), isolated and independent tests.',
    'Do not touch any other directory. Do not commit.',
  ].join('\n');

const healPrompt = (file: string, detail: string): string =>
  [
    'Use the Playwright Test healer agent to repair this generated draft without weakening its assertions.',
    `File: ${path.relative(REPO_ROOT, file)}`,
    `Failure: ${detail}`,
    'Rules: no fixed waits, role/test-id locators, web-first assertions that check real behavior. Edit only this file.',
  ].join('\n');

const evaluate = async (file: string): Promise<DraftOutcome> => {
  const gate = evaluateDraft(file);
  if (!gate.passed) {
    return { file, gate, runtime: null, kept: false, healed: false };
  }
  const runtime = await threeGreen(file);
  return { file, gate, runtime, kept: runtime.passed, healed: false };
};

const rel = (file: string): string => path.relative(REPO_ROOT, file);

const renderReport = (
  args: CliArgs,
  tooling: Tooling,
  generatedCount: number,
  outcomes: DraftOutcome[],
): string => {
  const kept = outcomes.filter((o) => o.kept);
  const rejected = outcomes.filter((o) => !o.kept);
  const lines: string[] = [];
  lines.push('# Agent run report', '');
  lines.push(`- Generated at: ${new Date().toISOString()}`);
  lines.push(`- Explored target: ${args.url}`);
  lines.push(`- Goal: ${args.goal}`);
  lines.push(
    `- Agent tooling: ${tooling.available ? 'available (AI CLI + agent definitions)' : `unavailable (${tooling.missing.join('; ')})`}`,
  );
  lines.push(`- Drafts generated this run: ${generatedCount}`);
  lines.push(`- Drafts evaluated: ${outcomes.length}`);
  lines.push(`- Kept: ${kept.length}`);
  lines.push(`- Rejected: ${rejected.length}`, '');
  lines.push('## Kept drafts', '');
  if (kept.length === 0) lines.push('None.', '');
  for (const o of kept) {
    lines.push(
      `- \`${rel(o.file)}\` static gate passed, 3/3 green (${o.runtime?.detail ?? 'n/a'}, runs=${o.runtime?.runs ?? 0})${o.healed ? ', healed' : ''}`,
    );
  }
  if (kept.length > 0) lines.push('');
  lines.push('## Rejected drafts', '');
  if (rejected.length === 0) lines.push('None.', '');
  for (const o of rejected) {
    lines.push(`- \`${rel(o.file)}\``);
    if (!o.gate.passed) {
      for (const reason of o.gate.reasons) lines.push(`  - static gate: ${reason}`);
    } else if (o.runtime) {
      lines.push(
        `  - repeat-each=3 run not fully green: ${o.runtime.detail} (runs=${o.runtime.runs})`,
      );
    }
  }
  if (rejected.length > 0) lines.push('');
  lines.push('## Stability', '');
  const executed = outcomes.filter((o) => o.runtime !== null);
  if (executed.length === 0) lines.push('No draft reached the repeat-each=3 run.', '');
  for (const o of executed) {
    lines.push(`- \`${rel(o.file)}\`: ${o.runtime?.detail ?? ''}`);
  }
  if (executed.length > 0) lines.push('');
  lines.push(
    'Human review required: kept drafts are quarantined in `agent/generated/` (gitignored). A passing gate proves hygiene and stability, not that the assertions are meaningful for the business goal. Review each kept draft before promoting it into `tests/`.',
    '',
  );
  return lines.join('\n');
};

const main = async (): Promise<void> => {
  const args = parseArgs(process.argv.slice(2));

  stage(1, 'Validate target against the security allow-list');
  try {
    assertAllowedHost(args.url);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`REFUSED: ${message}\n`);
    process.exit(1);
  }
  process.stdout.write(`allowed: ${args.url}\ngoal: ${args.goal}\n`);

  stage(2, 'Explore, plan and generate');
  const tooling = detectTooling();
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const before = fingerprint(listDrafts());
  let generatedCount = 0;
  if (tooling.available) {
    process.stdout.write(`agent tooling available, invoking: ${tooling.cli ?? ''}\n`);
    const ok = invokeAi(tooling, generationPrompt(args));
    if (!ok)
      process.stdout.write(
        'notice: the AI CLI exited with a failure; evaluating whatever drafts exist\n',
      );
    const afterFiles = listDrafts();
    generatedCount = afterFiles.filter((file) => {
      const previous = before.get(file);
      return previous === undefined || previous !== fs.statSync(file).mtimeMs;
    }).length;
  } else {
    process.stdout.write(
      [
        'notice: automated generation is NOT available, nothing was generated or faked.',
        `missing: ${tooling.missing.join('; ')}`,
        'enable it with `npx playwright init-agents` plus an AI CLI exported as AGENT_AI_CLI.',
        'continuing over drafts already present in agent/generated/.',
      ].join('\n') + '\n',
    );
  }
  const drafts = listDrafts();
  process.stdout.write(
    `drafts to evaluate: ${drafts.length} (generated this run: ${generatedCount})\n`,
  );

  stage(3, 'Static gate and repeat-each=3 run');
  const outcomes: DraftOutcome[] = [];
  for (const file of drafts) {
    const outcome = await evaluate(file);
    const verdict = outcome.kept
      ? 'KEPT'
      : outcome.gate.passed
        ? 'REJECTED (not 3/3 green)'
        : 'REJECTED (static gate)';
    process.stdout.write(`${verdict}: ${rel(file)}\n`);
    for (const reason of outcome.gate.reasons) process.stdout.write(`    - ${reason}\n`);
    if (outcome.runtime) process.stdout.write(`    run: ${outcome.runtime.detail}\n`);
    outcomes.push(outcome);
  }

  stage(4, 'Heal failing drafts');
  const healable = outcomes.filter((o) => o.gate.passed && !o.kept);
  if (healable.length === 0) {
    process.stdout.write('nothing to heal\n');
  } else if (!tooling.available) {
    process.stdout.write(
      `skipped: healing needs the AI CLI and agent definitions; ${healable.length} draft(s) stay rejected\n`,
    );
  } else {
    for (const outcome of healable) {
      process.stdout.write(`healing ${rel(outcome.file)}\n`);
      invokeAi(tooling, healPrompt(outcome.file, outcome.runtime?.detail ?? 'unknown failure'));
      const reevaluated = await evaluate(outcome.file);
      const index = outcomes.indexOf(outcome);
      outcomes[index] = { ...reevaluated, healed: true };
      process.stdout.write(`  after heal: ${reevaluated.kept ? 'KEPT' : 'REJECTED'}\n`);
    }
  }

  stage(5, 'Acceptance decision');
  const kept = outcomes.filter((o) => o.kept);
  const rejected = outcomes.filter((o) => !o.kept);
  process.stdout.write(`kept: ${kept.length}  rejected: ${rejected.length}\n`);
  for (const o of rejected) process.stdout.write(`  rejected: ${rel(o.file)}\n`);

  stage(6, 'Write report');
  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, renderReport(args, tooling, generatedCount, outcomes), 'utf8');
  process.stdout.write(`report: ${args.out}\n`);
  process.stdout.write(
    `\nSummary: evaluated=${outcomes.length} kept=${kept.length} rejected=${rejected.length} generated=${generatedCount}\n`,
  );
  process.stdout.write(
    'Human review required: generated drafts are never auto-trusted or committed.\n',
  );
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.stderr.write(`auto: unexpected failure: ${message}\n`);
  process.exit(1);
});
