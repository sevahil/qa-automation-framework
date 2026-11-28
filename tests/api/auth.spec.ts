import { booker } from '../../src/config/env';
import { expect, test } from '../../src/fixtures';

test.describe('Restful Booker auth', () => {
  test('@smoke valid credentials return a token', async ({ bookingClient }) => {
    const response = await bookingClient.authRaw(booker.auth.username, booker.auth.password);

    expect(response.status()).toBe(200);
    const body = (await response.json()) as { token?: unknown };
    expect(typeof body.token).toBe('string');
    expect(body.token).not.toHaveLength(0);
  });

  test('@regression bad credentials answer 200 with a reason instead of 401', async ({
    bookingClient,
  }) => {
    test.info().annotations.push({
      type: 'finding',
      description:
        'POST /auth with bad credentials returns HTTP 200 and {"reason":"Bad credentials"} instead of 401',
    });

    const response = await bookingClient.authRaw(booker.auth.username, 'definitely-wrong-password');

    expect(response.status()).toBe(200);
    const body = (await response.json()) as { token?: unknown; reason?: unknown };
    expect(body.reason).toBe('Bad credentials');
    expect(body.token).toBeUndefined();
  });

  test('@smoke ping reports the service is up', async ({ bookingClient }) => {
    const response = await bookingClient.ping();

    expect(response.status()).toBe(201);
  });
});
