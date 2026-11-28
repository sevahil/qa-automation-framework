import { spawnSync } from 'child_process';
import * as path from 'path';

export interface ThreeGreenResult {
  passed: boolean;
  runs: number;
  detail: string;
}

export const REPO_ROOT = path.resolve(__dirname, '..');
export const DRAFT_CONFIG = path.join(__dirname, 'playwright.drafts.config.ts');

const countOf = (output: string, label: string): number => {
  const match = new RegExp(`(\\d+)\\s+${label}\\b`).exec(output);
  return match && match[1] ? Number(match[1]) : 0;
};

export const threeGreen = (testFile: string): Promise<ThreeGreenResult> =>
  new Promise((resolve) => {
    const result = spawnSync(
      'npx',
      [
        'playwright',
        'test',
        '--config',
        DRAFT_CONFIG,
        path.resolve(testFile),
        '--repeat-each=3',
        '--reporter=line',
        '--retries=0',
      ],
      {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        timeout: 10 * 60 * 1000,
        env: { ...process.env, CI: '' },
      },
    );
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
    const passedCount = countOf(output, 'passed');
    const failedCount = countOf(output, 'failed');
    const flakyCount = countOf(output, 'flaky');
    const skippedCount = countOf(output, 'skipped');
    const runs = passedCount + failedCount + flakyCount + skippedCount;
    const exitedClean = result.status === 0 && !result.error;
    const allGreen = exitedClean && failedCount === 0 && flakyCount === 0 && skippedCount === 0;
    const repeatedThrice = runs >= 3 && runs % 3 === 0;
    const passed = allGreen && repeatedThrice;
    const detail = result.error
      ? `could not execute playwright: ${result.error.message}`
      : `exit=${String(result.status)} passed=${passedCount} failed=${failedCount} flaky=${flakyCount} skipped=${skippedCount}`;
    resolve({ passed, runs, detail });
  });
