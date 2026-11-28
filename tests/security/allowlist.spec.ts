import { booker, saucedemo } from '../../src/config/env';
import { assertAllowedHost } from '../../src/config/security-allowlist';
import { expect, test } from '../../src/fixtures';

test.describe('Security scope guard', () => {
  test('@security @smoke allow-listed hosts are accepted', () => {
    expect(() => assertAllowedHost(saucedemo.baseURL)).not.toThrow();
    expect(() => assertAllowedHost(booker.baseURL)).not.toThrow();
  });

  test('@security hosts outside the allow-list are refused', () => {
    expect(() => assertAllowedHost('http://evil.example.com')).toThrow(/not permitted/);
    expect(() => assertAllowedHost('https://saucedemo.com.evil.example.com/login')).toThrow(
      /not permitted/,
    );
  });

  test('@security empty and malformed targets are refused', () => {
    expect(() => assertAllowedHost('   ')).toThrow(/empty/);
    expect(() => assertAllowedHost('http://')).toThrow();
  });
});
