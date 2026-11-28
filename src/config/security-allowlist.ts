import type { SecurityConfig } from './types';

const defaultAllowedHosts = ['www.saucedemo.com', 'saucedemo.com', 'restful-booker.herokuapp.com'];

const parseHostList = (raw: string): string[] =>
  raw
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter((host) => host.length > 0);

const resolveAllowedHosts = (): string[] => {
  const override = process.env.SECURITY_ALLOWED_HOSTS;
  return override && override.trim().length > 0
    ? parseHostList(override)
    : [...defaultAllowedHosts];
};

export const securityConfig: SecurityConfig = {
  allowedHosts: resolveAllowedHosts(),
};

const extractHostname = (target: string): string => {
  const trimmed = target.trim();
  if (trimmed.length === 0) {
    throw new Error('Security allow-list: target is empty');
  }
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    return new URL(candidate).hostname.toLowerCase();
  } catch {
    throw new Error(`Security allow-list: cannot parse host from target "${target}"`);
  }
};

export const assertAllowedHost = (target: string): void => {
  const hostname = extractHostname(target);
  if (!securityConfig.allowedHosts.includes(hostname)) {
    throw new Error(
      `Security allow-list: host "${hostname}" is not permitted. Allowed hosts: ${securityConfig.allowedHosts.join(', ')}`,
    );
  }
};
