import { buildBooking } from '../../src/data/booking.factory';
import { expect, test } from '../../src/fixtures';

test.describe('Booking CRUD', () => {
  test('@smoke created booking can be read back with echoed fields', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    const booking = buildBooking();
    const { id, body } = await bookingClient.create(booking);
    bookingCleanup.register(id);

    expect(body.booking).toEqual(booking);

    const response = await bookingClient.get(id);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual(booking);
  });

  test('@smoke update with token replaces the booking', async ({
    bookingClient,
    bookingCleanup,
    authToken,
  }) => {
    const { id } = await bookingClient.create(buildBooking());
    bookingCleanup.register(id);
    const replacement = buildBooking({ totalprice: 777, depositpaid: true });

    const response = await bookingClient.update(id, replacement, authToken);

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual(replacement);
    const reread = await bookingClient.get(id);
    expect(reread.status()).toBe(200);
    expect(await reread.json()).toEqual(replacement);
  });

  test('@regression partial update with token changes only the patched field', async ({
    bookingClient,
    bookingCleanup,
    authToken,
  }) => {
    const original = buildBooking();
    const { id } = await bookingClient.create(original);
    bookingCleanup.register(id);

    const response = await bookingClient.patch(id, { firstname: 'Patched' }, authToken);

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ ...original, firstname: 'Patched' });
    const reread = await bookingClient.get(id);
    expect(await reread.json()).toEqual({ ...original, firstname: 'Patched' });
  });

  test('@smoke delete with token removes the booking', async ({
    bookingClient,
    bookingCleanup,
    authToken,
  }) => {
    const { id } = await bookingClient.create(buildBooking());
    bookingCleanup.register(id);

    const response = await bookingClient.remove(id, authToken);
    bookingCleanup.unregister(id);

    expect(response.status()).toBe(201);
    const after = await bookingClient.get(id);
    expect(after.status()).toBe(404);
  });

  test('@regression deleting an already deleted booking returns 405', async ({
    bookingClient,
    bookingCleanup,
    authToken,
  }) => {
    const { id } = await bookingClient.create(buildBooking());
    bookingCleanup.register(id);
    const first = await bookingClient.remove(id, authToken);
    bookingCleanup.unregister(id);
    expect(first.status()).toBe(201);

    const second = await bookingClient.remove(id, authToken);

    expect(second.status()).toBe(405);
  });

  test('@regression update without a token is forbidden', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    const original = buildBooking();
    const { id } = await bookingClient.create(original);
    bookingCleanup.register(id);

    const response = await bookingClient.update(id, buildBooking({ firstname: 'Intruder' }), '');

    expect(response.status()).toBe(403);
    const reread = await bookingClient.get(id);
    expect(await reread.json()).toEqual(original);
  });

  test('@regression update with an invalid token is forbidden', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    const original = buildBooking();
    const { id } = await bookingClient.create(original);
    bookingCleanup.register(id);

    const response = await bookingClient.update(id, buildBooking({ firstname: 'Intruder' }), 'x');

    expect(response.status()).toBe(403);
    const reread = await bookingClient.get(id);
    expect(await reread.json()).toEqual(original);
  });

  test('@regression unknown booking id returns 404', async ({ bookingClient }) => {
    const response = await bookingClient.get(0);

    expect(response.status()).toBe(404);
  });

  test('@regression list filtered by unique names contains the created booking', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    const booking = buildBooking();
    const { id } = await bookingClient.create(booking);
    bookingCleanup.register(id);

    const response = await bookingClient.list({
      firstname: booking.firstname,
      lastname: booking.lastname,
    });

    expect(response.status()).toBe(200);
    const ids = ((await response.json()) as { bookingid: number }[]).map((row) => row.bookingid);
    expect(ids).toContain(id);
  });
});
