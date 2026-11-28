import { booker } from '../../src/config/env';
import { assertAllowedHost } from '../../src/config/security-allowlist';
import { buildBooking } from '../../src/data/booking.factory';
import { expect, test } from '../../src/fixtures';

const jsonHeaders = { Accept: 'application/json', 'Content-Type': 'application/json' };

const finding = (description: string): void => {
  test.info().annotations.push({ type: 'finding', description });
};

test.describe('Restful Booker authorization', () => {
  test.beforeEach(() => {
    assertAllowedHost(booker.baseURL);
  });

  test('@security @smoke PUT without a token is rejected with 403', async ({
    request,
    bookingClient,
    bookingCleanup,
  }) => {
    const original = buildBooking();
    const { id } = await bookingClient.create(original);
    bookingCleanup.register(id);

    const response = await request.put(`${booker.baseURL}/booking/${id}`, {
      headers: jsonHeaders,
      data: buildBooking(),
    });

    expect(response.status()).toBe(403);
    const stored = (await (await bookingClient.get(id)).json()) as { firstname: string };
    expect(stored.firstname).toBe(original.firstname);
  });

  test('@security PATCH with an invalid token is rejected with 403', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    const booking = buildBooking();
    const { id } = await bookingClient.create(booking);
    bookingCleanup.register(id);

    const response = await bookingClient.patch(id, { firstname: 'Tampered' }, 'not-a-real-token');

    expect(response.status()).toBe(403);
    const stored = (await (await bookingClient.get(id)).json()) as { firstname: string };
    expect(stored.firstname).toBe(booking.firstname);
  });

  test('@security DELETE without a token is rejected with 403 and keeps the booking', async ({
    request,
    bookingClient,
    bookingCleanup,
  }) => {
    const { id } = await bookingClient.create(buildBooking());
    bookingCleanup.register(id);

    const response = await request.delete(`${booker.baseURL}/booking/${id}`, {
      headers: jsonHeaders,
    });

    expect(response.status()).toBe(403);
    expect((await bookingClient.get(id)).status()).toBe(200);
  });

  test('@security FINDING: any valid admin token can modify any booking (no per-owner authorization)', async ({
    bookingClient,
    bookingCleanup,
    authToken,
  }) => {
    const original = buildBooking();
    const { id } = await bookingClient.create(original);
    bookingCleanup.register(id);

    const response = await bookingClient.patch(id, { firstname: 'ForeignEdit' }, authToken);

    expect(response.status()).toBe(200);
    const stored = (await (await bookingClient.get(id)).json()) as { firstname: string };
    expect(stored.firstname).toBe('ForeignEdit');
    finding(
      'Booking records carry no owner: a single shared admin token modifies any booking id created by anyone (BOLA-style, single-role API)',
    );
  });

  test('@security FINDING: PATCH is also authorized by HTTP Basic credentials', async ({
    request,
    bookingClient,
    bookingCleanup,
  }) => {
    const { id } = await bookingClient.create(buildBooking());
    bookingCleanup.register(id);
    const basic = Buffer.from(`${booker.auth.username}:${booker.auth.password}`).toString('base64');

    const response = await request.patch(`${booker.baseURL}/booking/${id}`, {
      headers: { ...jsonHeaders, Authorization: `Basic ${basic}` },
      data: { firstname: 'BasicAuthEdit' },
    });

    expect(response.status()).toBe(200);
    const stored = (await (await bookingClient.get(id)).json()) as { firstname: string };
    expect(stored.firstname).toBe('BasicAuthEdit');
    finding(
      'PATCH /booking/:id accepts static HTTP Basic credentials in addition to the token cookie, widening the authentication surface',
    );
  });
});
