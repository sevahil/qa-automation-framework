import 'dotenv/config';
import { z } from 'zod';
import { buildBookerConfig } from './apps/restful-booker';
import { buildSauceDemoConfig } from './apps/saucedemo';
import type { AppName, BookerConfig, EnvName, SauceDemoConfig } from './types';

const envNames: readonly EnvName[] = ['local', 'ci'];

const resolveEnvName = (): EnvName => {
  const raw = (process.env.ENV ?? '').trim();
  if (raw.length === 0) {
    return 'local';
  }
  const match = envNames.find((name) => name === raw);
  if (!match) {
    throw new Error(`Invalid ENV value "${raw}". Expected one of: ${envNames.join(', ')}`);
  }
  return match;
};

const httpUrl = z.url({ protocol: /^https?$/ });
const positiveMs = z.number().int().positive();

const timeoutsSchema = z.object({
  action: positiveMs,
  navigation: positiveMs,
  expect: positiveMs,
});

const credentialSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const sauceDemoSchema = z.object({
  baseURL: httpUrl,
  users: z
    .record(
      z.enum([
        'standard_user',
        'locked_out_user',
        'problem_user',
        'performance_glitch_user',
        'error_user',
        'visual_user',
      ]),
      credentialSchema,
    )
    .refine((users) => Object.keys(users).length > 0, {
      message: 'users must not be empty',
    }),
  products: z.array(z.object({ name: z.string().min(1), price: z.number().positive() })).min(1),
  sortOptions: z.array(z.string().min(1)).min(1),
  taxRate: z.number().min(0).max(1),
  timeouts: timeoutsSchema,
});

const bookerSchema = z.object({
  baseURL: httpUrl,
  auth: credentialSchema,
  timeouts: timeoutsSchema,
});

const describeIssues = (issues: z.core.$ZodIssue[]): string =>
  issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ');

const validate = <T>(label: string, schema: z.ZodType<T>, value: unknown): T => {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(`Invalid ${label} configuration: ${describeIssues(result.error.issues)}`);
  }
  return result.data;
};

const deepFreeze = <T>(value: T): Readonly<T> => {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach((child) => deepFreeze(child));
  }
  return value;
};

export const envName: EnvName = resolveEnvName();

export const saucedemo: Readonly<SauceDemoConfig> = deepFreeze(
  validate<SauceDemoConfig>('saucedemo', sauceDemoSchema, buildSauceDemoConfig()),
);

export const booker: Readonly<BookerConfig> = deepFreeze(
  validate<BookerConfig>('restful-booker', bookerSchema, buildBookerConfig()),
);

export function getConfig(app: 'saucedemo'): Readonly<SauceDemoConfig>;
export function getConfig(app: 'restful-booker'): Readonly<BookerConfig>;
export function getConfig(app: AppName): Readonly<SauceDemoConfig | BookerConfig>;
export function getConfig(app: AppName): Readonly<SauceDemoConfig | BookerConfig> {
  return app === 'saucedemo' ? saucedemo : booker;
}
