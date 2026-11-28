import { booker, saucedemo } from '../../src/config/env';
import { assertAllowedHost } from '../../src/config/security-allowlist';
import { expect, test } from '../../src/fixtures';

const SECURITY_HEADERS = [
  'content-security-policy',
  'strict-transport-security',
  'x-frame-options',
  'x-content-type-options',
] as const;

const finding = (description: string): void => {
  test.info().annotations.push({ type: 'finding', description });
};

test.describe('Security response headers', () => {
  test('@security FINDING: Sauce Demo omits all baseline security headers', async ({ request }) => {
    assertAllowedHost(saucedemo.baseURL);

    const response = await request.get(saucedemo.baseURL);

    expect(response.status()).toBe(200);
    const headers = response.headers();
    for (const header of SECURITY_HEADERS) {
      expect(headers[header], `${header} should be absent`).toBeUndefined();
      finding(`Sauce Demo responses lack the ${header} header`);
    }
  });

  test('@security FINDING: Restful Booker discloses its stack and omits security headers', async ({
    request,
  }) => {
    assertAllowedHost(booker.baseURL);

    const response = await request.get(`${booker.baseURL}/booking/1`);

    const headers = response.headers();
    expect(headers['x-powered-by']).toBe('Express');
    finding('Restful Booker exposes "x-powered-by: Express", disclosing the server framework');
    for (const header of SECURITY_HEADERS) {
      expect(headers[header], `${header} should be absent`).toBeUndefined();
      finding(`Restful Booker responses lack the ${header} header`);
    }
  });
});
