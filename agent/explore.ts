import { chromium, type Browser, type ConsoleMessage, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { assertAllowedHost } from '../src/config/security-allowlist';

interface CliArgs {
  url: string;
  mission: string;
  timeMs: number;
  model: string;
  maxActions: number;
}

interface ElementSummary {
  index: number;
  tag: string;
  type: string;
  name: string;
  placeholder: string;
  text: string;
}

interface ActionDecision {
  action: 'fill' | 'click' | 'reload' | 'goBack';
  elementIndex?: number;
  value?: string;
  submit?: boolean;
  description: string;
}

interface Judgement {
  looksWrong: boolean;
  reason: string;
  severity: 'P1' | 'P2' | 'P3';
}

interface Finding {
  description: string;
  reason: string;
  severity: string;
  confirmations: string;
  actions: ActionDecision[];
  evidence: { afterText: string; consoleMessages: string[] };
}

const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';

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
  const timeMinutes = Number(values.get('time') ?? '10');
  return {
    url,
    mission:
      values.get('mission') ??
      'explore the page with unusual inputs and out-of-order actions, looking for real bugs',
    timeMs: (Number.isFinite(timeMinutes) ? timeMinutes : 10) * 60_000,
    model: values.get('model') ?? 'qwen2.5:14b',
    maxActions: Number(values.get('max-actions') ?? '60'),
  };
};

const askOllama = async (model: string, prompt: string): Promise<string> => {
  const response = await fetch(`${OLLAMA_URL}/api/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      format: 'json',
      stream: false,
      options: { temperature: 0.4 },
    }),
  });
  if (!response.ok) {
    throw new Error(`Ollama request failed: ${response.status} ${await response.text()}`);
  }
  const body = (await response.json()) as { response: string };
  return body.response;
};

const extractElements = (page: Page): Promise<ElementSummary[]> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('input, button, a, select, textarea')).map(
      (el, index) => ({
        index,
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type') ?? '',
        name: el.getAttribute('name') ?? el.getAttribute('data-test') ?? el.id ?? '',
        placeholder: el.getAttribute('placeholder') ?? '',
        text: (el.textContent ?? '').trim().slice(0, 40),
      }),
    ),
  );

const extractBodyText = async (page: Page): Promise<string> =>
  (await page.locator('body').innerText()).trim().slice(0, 1200);

const retryAfterNavigation = async <T>(page: Page, extract: () => Promise<T>): Promise<T> => {
  try {
    return await extract();
  } catch {
    await page.waitForLoadState('domcontentloaded', { timeout: 10_000 }).catch(() => {});
    return extract();
  }
};

const listElements = (page: Page): Promise<ElementSummary[]> =>
  retryAfterNavigation(page, () => extractElements(page));

const bodyText = (page: Page): Promise<string> =>
  retryAfterNavigation(page, () => extractBodyText(page));

const decideNextAction = async (
  model: string,
  mission: string,
  url: string,
  text: string,
  elements: ElementSummary[],
  history: string[],
): Promise<ActionDecision | null> => {
  const prompt = `You are an exploratory tester probing a web page for real bugs. Mission: ${mission}.

Current page state:
URL: ${url}
Visible text (truncated): """${text}"""

Interactive elements (choose by index):
${elements.map((e) => `${e.index}: <${e.tag}${e.type ? ` type=${e.type}` : ''}> name="${e.name}" placeholder="${e.placeholder}" text="${e.text}"`).join('\n')}

Actions already tried in this sequence (most recent last):
${history.length ? history.map((h) => `- ${h}`).join('\n') : '(none yet)'}

Propose exactly ONE next action. Prefer unusual, edge-case, or out-of-order inputs: empty values, very long strings, whitespace-only, special characters, emoji, SQL/script-looking strings, double-submits, going back, reloading. Do not repeat an action already tried in this sequence. For "fill", set "submit" to true if the point of this action is to see how the app reacts to the value (almost always the case) - only leave it false if you specifically want to inspect the field's state without triggering validation.

Respond with ONLY this JSON shape, no other text:
{"action": "fill" | "click" | "reload" | "goBack", "elementIndex": <number, required for fill/click>, "value": "<string, required for fill>", "submit": <boolean, only for fill>, "description": "<short human-readable description of this action>"}`;

  try {
    const raw = await askOllama(model, prompt);
    const decision = JSON.parse(raw) as ActionDecision;
    if (!['fill', 'click', 'reload', 'goBack'].includes(decision.action)) return null;
    return decision;
  } catch {
    return null;
  }
};

const judge = async (
  model: string,
  actionDescription: string,
  afterText: string,
  consoleSince: string[],
  submitted: boolean,
): Promise<Judgement | null> => {
  const prompt = `You are reviewing whether a web app's behaviour after a test action is a real bug, for exploratory testing.

Action taken: ${actionDescription}
This action was ${submitted ? 'submitted (Enter was pressed after filling the field)' : 'NOT submitted - the value was only typed into the field, no form submission or validation trigger happened'}.

Page state after the action:
Visible text (truncated): """${afterText}"""
Console messages since the action: ${consoleSince.length ? consoleSince.join('\n') : '(none)'}

Important: an app correctly rejecting invalid input with a clear error message (e.g. "X is required", "invalid value") is CORRECT behaviour, not a bug - do not flag it. If the action was NOT submitted, do not flag "no validation message" or "no feedback" as a bug - nothing was submitted, so no feedback is expected. Only flag genuine problems: a crash, a wrong or garbled result, data corruption, a security leak, a confusing or broken UI state, or an unexpected console error unrelated to normal validation.

Respond with ONLY this JSON shape, no other text:
{"looksWrong": true | false, "reason": "<short explanation>", "severity": "P1" | "P2" | "P3"}`;

  try {
    const raw = await askOllama(model, prompt);
    return JSON.parse(raw) as Judgement;
  } catch {
    return null;
  }
};

const execute = async (
  page: Page,
  elements: ElementSummary[],
  decision: ActionDecision,
): Promise<boolean> => {
  try {
    if (decision.action === 'reload') {
      await page.reload({ timeout: 10_000 });
      return true;
    }
    if (decision.action === 'goBack') {
      await page.goBack({ timeout: 10_000 });
      return true;
    }
    if (decision.elementIndex === undefined || !elements[decision.elementIndex]) return false;
    const locator = page.locator('input, button, a, select, textarea').nth(decision.elementIndex);
    if (decision.action === 'fill') {
      await locator.fill(decision.value ?? '', { timeout: 5_000 });
      if (decision.submit) {
        await locator.press('Enter', { timeout: 5_000 });
      }
      return true;
    }
    if (decision.action === 'click') {
      await locator.click({ timeout: 5_000 });
      return true;
    }
    return false;
  } catch {
    return false;
  }
};

const wasSubmitted = (decision: ActionDecision): boolean =>
  decision.action !== 'fill' || decision.submit === true;

const attachConsoleCapture = (page: Page, buffer: string[]): void => {
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      buffer.push(`[${msg.type()}] ${msg.text()}`);
    }
  });
};

const replayAndJudge = async (
  browser: Browser,
  args: CliArgs,
  actions: ActionDecision[],
): Promise<Judgement | null> => {
  const page = await browser.newPage();
  const consoleBuffer: string[] = [];
  attachConsoleCapture(page, consoleBuffer);
  await page.goto(args.url, { timeout: 15_000 });
  let elements = await listElements(page);
  for (const action of actions) {
    await execute(page, elements, action);
    elements = await listElements(page);
  }
  const text = await bodyText(page);
  const lastAction = actions.at(-1);
  const result = await judge(
    args.model,
    lastAction?.description ?? '',
    text,
    consoleBuffer,
    lastAction ? wasSubmitted(lastAction) : true,
  );
  await page.close();
  return result;
};

const renderAction = (action: ActionDecision): string =>
  action.action === 'fill' ? `Fill "${action.value}" — ${action.description}` : action.description;

const writeReport = async (args: CliArgs, findings: Finding[]): Promise<string> => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = join(__dirname, 'explore-results', stamp);
  await mkdir(outDir, { recursive: true });
  await writeFile(
    join(outDir, 'findings.json'),
    JSON.stringify({ url: args.url, findings }, null, 2),
  );

  const markdown = [
    `# Explore findings: ${args.url}`,
    '',
    'Candidates from an LLM judge, reproduced 3/3 unless noted - triage by hand before acting on any of these.',
    '',
    ...findings.flatMap((finding, i) => [
      `## ${i + 1}. [${finding.severity}] (${finding.confirmations}) ${finding.description}`,
      '',
      `**Reason:** ${finding.reason}`,
      '',
      '**Action sequence:**',
      ...finding.actions.map((action, j) => `${j + 1}. ${renderAction(action)}`),
      '',
      '**Page text after the action:**',
      '```',
      finding.evidence.afterText,
      '```',
      '',
      '**Console messages since the action:**',
      '```',
      finding.evidence.consoleMessages.join('\n') || '(none)',
      '```',
      '',
    ]),
  ].join('\n');
  await writeFile(join(outDir, 'report.md'), markdown);

  return outDir;
};

const main = async (): Promise<void> => {
  const args = parseArgs(process.argv.slice(2));

  process.stdout.write('[1/2] Validate target against the security allow-list\n');
  try {
    assertAllowedHost(args.url);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`REFUSED: ${message}\n`);
    process.exit(1);
  }
  process.stdout.write(`allowed: ${args.url}\n`);

  process.stdout.write(
    `[2/2] Exploring ${args.url} for up to ${args.timeMs / 60_000} min with model "${args.model}", mission "${args.mission}"\n`,
  );

  const browser = await chromium.launch();
  let page = await browser.newPage();
  let consoleBuffer: string[] = [];
  attachConsoleCapture(page, consoleBuffer);
  await page.goto(args.url, { timeout: 15_000 });

  const findings: Finding[] = [];
  let sequence: ActionDecision[] = [];
  let actionCount = 0;
  let consecutiveFailures = 0;
  const MAX_CONSECUTIVE_FAILURES = 5;
  const deadline = Date.now() + args.timeMs;

  while (Date.now() < deadline && actionCount < args.maxActions) {
    try {
      const elements = await listElements(page);
      const text = await bodyText(page);
      consecutiveFailures = 0;
      const decision = await decideNextAction(
        args.model,
        args.mission,
        args.url,
        text,
        elements,
        sequence.map((a) => a.description),
      );
      if (!decision) continue;

      consoleBuffer.length = 0;
      const ok = await execute(page, elements, decision);
      actionCount += 1;
      if (!ok) continue;

      sequence = [...sequence, decision];
      const afterText = await bodyText(page);
      const consoleAtJudgement = [...consoleBuffer];
      const verdict = await judge(
        args.model,
        decision.description,
        afterText,
        consoleAtJudgement,
        wasSubmitted(decision),
      );
      process.stdout.write(
        `  [${actionCount}/${args.maxActions}] ${decision.description} -> ${verdict?.looksWrong ? 'looks wrong, reproducing' : 'ok'}\n`,
      );

      if (verdict?.looksWrong) {
        let confirmations = 1;
        for (let i = 0; i < 2; i += 1) {
          const replay = await replayAndJudge(browser, args, sequence);
          if (replay?.looksWrong) confirmations += 1;
        }
        if (confirmations >= 2) {
          findings.push({
            description: decision.description,
            reason: verdict.reason,
            severity: verdict.severity,
            confirmations: `${confirmations}/3`,
            actions: sequence,
            evidence: { afterText, consoleMessages: consoleAtJudgement },
          });
        }
        await page.goto(args.url, { timeout: 15_000 });
        sequence = [];
      } else if (sequence.length >= 6) {
        await page.goto(args.url, { timeout: 15_000 });
        sequence = [];
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      consecutiveFailures += 1;
      process.stdout.write(
        `  (recovering from an unexpected error, ${consecutiveFailures}/${MAX_CONSECUTIVE_FAILURES}: ${message.split('\n')[0]})\n`,
      );
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        process.stdout.write(
          `  giving up: ${MAX_CONSECUTIVE_FAILURES} consecutive unrecoverable errors, the target is not responding\n`,
        );
        break;
      }
      if (page.isClosed()) {
        page = await browser.newPage();
        consoleBuffer = [];
        attachConsoleCapture(page, consoleBuffer);
      }
      await page.goto(args.url, { timeout: 15_000 }).catch(() => {});
      sequence = [];
    }
  }

  await browser.close();

  process.stdout.write(
    `\nDone: ${actionCount} action(s) tried, ${findings.length} finding(s) confirmed.\n`,
  );
  for (const finding of findings) {
    process.stdout.write(
      `  [${finding.severity}] (${finding.confirmations}) ${finding.description} — ${finding.reason}\n`,
    );
  }
  if (findings.length > 0) {
    const outDir = await writeReport(args, findings);
    process.stdout.write(
      `\nThese are candidates from an LLM judge, not pre-verified claims - triage by hand.\nEvidence (action sequence, after-text, console messages) written to ${outDir}\n`,
    );
  }
};

main();
