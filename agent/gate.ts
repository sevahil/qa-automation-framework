import * as fs from 'fs';

export interface GateResult {
  file: string;
  passed: boolean;
  reasons: string[];
}

export interface GateReport {
  total: number;
  passed: number;
  rejected: number;
  results: GateResult[];
  passedFiles: string[];
  rejectedFiles: string[];
}

interface Assertion {
  matcher: string;
  subject: string;
  awaited: boolean;
  literalSubject: boolean;
}

const WEB_FIRST_MATCHERS = new Set([
  'toBeVisible',
  'toBeHidden',
  'toBeAttached',
  'toBeDetached',
  'toBeEnabled',
  'toBeDisabled',
  'toBeEditable',
  'toBeEmpty',
  'toBeFocused',
  'toBeChecked',
  'toBeInViewport',
  'toHaveText',
  'toContainText',
  'toHaveValue',
  'toHaveValues',
  'toHaveCount',
  'toHaveAttribute',
  'toHaveClass',
  'toContainClass',
  'toHaveCSS',
  'toHaveId',
  'toHaveJSProperty',
  'toHaveTitle',
  'toHaveURL',
  'toHaveScreenshot',
  'toMatchAriaSnapshot',
  'toHaveAccessibleName',
  'toHaveAccessibleDescription',
  'toHaveRole',
  'toBeOK',
]);

const STRONG_MATCHERS = new Set([
  'toHaveText',
  'toContainText',
  'toHaveValue',
  'toHaveValues',
  'toHaveCount',
  'toHaveAttribute',
  'toHaveClass',
  'toContainClass',
  'toHaveCSS',
  'toHaveId',
  'toHaveJSProperty',
  'toHaveTitle',
  'toHaveURL',
  'toHaveScreenshot',
  'toMatchAriaSnapshot',
  'toHaveAccessibleName',
  'toHaveAccessibleDescription',
  'toHaveRole',
  'toBeOK',
  'toBe',
  'toEqual',
  'toStrictEqual',
  'toMatch',
  'toMatchObject',
  'toContain',
  'toContainEqual',
  'toHaveLength',
  'toHaveProperty',
  'toBeGreaterThan',
  'toBeGreaterThanOrEqual',
  'toBeLessThan',
  'toBeLessThanOrEqual',
  'toBeCloseTo',
]);

const VALUE_MATCHERS_NEEDING_SUBJECT_CHECK = new Set(['toBe', 'toEqual', 'toStrictEqual']);

const STATE_PROBE = /\.(isVisible|isHidden|isEnabled|isDisabled|isChecked|isEditable)\s*\(/;

const LITERAL_SUBJECT =
  /^(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`$]*`|-?\d[\d_.]*|true|false|null|undefined)$/;

const stripComments = (source: string): string => {
  let out = '';
  let i = 0;
  const n = source.length;
  while (i < n) {
    const ch = source.charAt(i);
    const next = source.charAt(i + 1);
    if (ch === '/' && next === '/') {
      while (i < n && source.charAt(i) !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(source.charAt(i) === '*' && source.charAt(i + 1) === '/')) i += 1;
      i += 2;
      out += ' ';
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < n && source.charAt(i) !== quote) {
        if (source.charAt(i) === '\\') {
          out += source.charAt(i);
          i += 1;
        }
        if (i < n) {
          out += source.charAt(i);
          i += 1;
        }
      }
      if (i < n) {
        out += quote;
        i += 1;
      }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
};

const readBalanced = (text: string, openIndex: number): { content: string; end: number } | null => {
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIndex; i < text.length; i += 1) {
    const ch = text.charAt(i);
    if (quote) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
    } else if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        return { content: text.slice(openIndex + 1, i), end: i };
      }
    }
  }
  return null;
};

const collectAssertions = (code: string): Assertion[] => {
  const assertions: Assertion[] = [];
  const pattern = /(?<![\w$.])expect(?:\.soft|\.poll)?\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(code)) !== null) {
    const openIndex = match.index + match[0].length - 1;
    const balanced = readBalanced(code, openIndex);
    if (!balanced) continue;
    const tail = code.slice(balanced.end + 1);
    const matcherMatch =
      /^\s*\.\s*(?:not\s*\.\s*)?(?:(?:resolves|rejects)\s*\.\s*)?(\w+)\s*\(/.exec(tail);
    if (!matcherMatch || !matcherMatch[1]) continue;
    const before = code.slice(0, match.index);
    const subject = balanced.content.trim();
    assertions.push({
      matcher: matcherMatch[1],
      subject,
      awaited: /\bawait\s*$/.test(before),
      literalSubject: LITERAL_SUBJECT.test(subject),
    });
  }
  return assertions;
};

const checkFixedWaits = (raw: string, reasons: string[]): void => {
  if (/\bwaitForTimeout\s*\(/.test(raw)) {
    reasons.push('fixed wait: uses waitForTimeout');
  }
  if (/\bsetTimeout\s*\(/.test(raw)) {
    reasons.push('fixed wait: uses setTimeout(');
  }
  if (/(?<![\w$])sleep\s*\(/.test(raw)) {
    reasons.push('fixed wait: uses sleep(');
  }
};

const checkBrittleLocators = (raw: string, reasons: string[]): void => {
  if (/\blocator\s*\(\s*(['"`])\s*\(*\s*\/\//.test(raw)) {
    reasons.push("brittle locator: XPath expression in locator('//...')");
  }
  if (/xpath\s*=/i.test(raw)) {
    reasons.push('brittle locator: xpath= selector');
  }
  if (/\blocator\s*\(\s*(['"`])\s*text\s*=/i.test(raw)) {
    reasons.push("brittle locator: raw locator('text=...') instead of getByRole/getByText");
  }
  if (/\blocator\s*\(\s*(['"`])[^'"`]*:nth-(?:child|of-type)\(/.test(raw)) {
    reasons.push('brittle locator: nth-based CSS selector');
  }
  if (/\blocator\s*\(\s*(['"`])[^'"`]*\1\s*\)\s*\.nth\s*\(/.test(raw)) {
    reasons.push('brittle locator: .nth( on a raw CSS locator');
  }
  if (/\bnth\s*=\s*\d/.test(raw)) {
    reasons.push('brittle locator: nth= selector engine');
  }
};

const checkTestStructure = (code: string, reasons: string[]): void => {
  if (!/(?<![\w$.])test\s*\(/.test(code)) {
    reasons.push('no test case: file declares no test(...)');
  }
  if (/(?<![\w$])test(?:\.describe)?\.(?:only|skip|fixme)\b/.test(code)) {
    reasons.push('test is focused or skipped (only/skip/fixme)');
  }
};

const checkAssertions = (code: string, reasons: string[]): void => {
  if (/\.then\s*\(/.test(code)) {
    reasons.push('polling hack: uses .then( instead of web-first assertions');
  }
  const assertions = collectAssertions(code);
  const meaningful = assertions.filter((a) => !a.literalSubject);

  const awaitedPresent = assertions.some((a) => a.awaited && !a.literalSubject);
  if (!awaitedPresent) {
    reasons.push('no web-first assertion: missing `await expect(` on a locator, page or response');
  }

  const unawaitedWebFirst = assertions.filter(
    (a) => !a.awaited && WEB_FIRST_MATCHERS.has(a.matcher),
  );
  if (unawaitedWebFirst.length > 0) {
    const names = [...new Set(unawaitedWebFirst.map((a) => a.matcher))].join(', ');
    reasons.push(`non-awaited web-first assertion(s) never verify anything: ${names}`);
  }

  if (meaningful.length === 0) {
    if (assertions.length > 0) {
      reasons.push('tautological assertions: every expect() subject is a literal');
    }
    return;
  }

  const strong = meaningful.filter((a) => {
    if (!STRONG_MATCHERS.has(a.matcher)) return false;
    if (VALUE_MATCHERS_NEEDING_SUBJECT_CHECK.has(a.matcher) && STATE_PROBE.test(a.subject)) {
      return false;
    }
    return true;
  });
  if (strong.length === 0) {
    reasons.push(
      'weak behavior check: only existence/visibility/state assertions, need at least one of toHaveText/toHaveURL/toHaveValue/toContainText/toHaveCount/toBe/toEqual',
    );
  }
};

export const evaluateSource = (source: string, file = '<source>'): GateResult => {
  const reasons: string[] = [];
  const code = stripComments(source);
  checkFixedWaits(source, reasons);
  checkBrittleLocators(source, reasons);
  checkTestStructure(code, reasons);
  checkAssertions(code, reasons);
  return { file, passed: reasons.length === 0, reasons };
};

export const evaluateDraft = (filePath: string): GateResult => {
  let source: string;
  try {
    source = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { file: filePath, passed: false, reasons: [`unreadable draft: ${message}`] };
  }
  if (source.trim().length === 0) {
    return { file: filePath, passed: false, reasons: ['empty draft'] };
  }
  return evaluateSource(source, filePath);
};

export const gateReport = (files: string[]): GateReport => {
  const results = files.map((file) => evaluateDraft(file));
  const passedFiles = results.filter((r) => r.passed).map((r) => r.file);
  const rejectedFiles = results.filter((r) => !r.passed).map((r) => r.file);
  return {
    total: results.length,
    passed: passedFiles.length,
    rejected: rejectedFiles.length,
    results,
    passedFiles,
    rejectedFiles,
  };
};
