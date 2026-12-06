import { buildBooking } from '../../src/data/booking.factory';
import { expect, test } from '../../src/fixtures';

test.describe('Booking concurrency', () => {
  test('@regression concurrent updates to the same booking do not corrupt the record', async ({
    bookingClient,
    bookingCleanup,
    authToken,
  }) => {
    const { id } = await bookingClient.create(buildBooking());
    bookingCleanup.register(id);
    const replacementA = buildBooking({ firstname: 'RaceA', totalprice: 111 });
    const replacementB = buildBooking({ firstname: 'RaceB', totalprice: 222 });

    const [responseA, responseB] = await Promise.all([
      bookingClient.update(id, replacementA, authToken),
      bookingClient.update(id, replacementB, authToken),
    ]);

    expect(responseA.status()).toBe(200);
    expect(responseB.status()).toBe(200);
    const reread = await bookingClient.get(id);
    const finalState = await reread.json();
    expect([replacementA, replacementB]).toContainEqual(finalState);
  });

  test('@regression concurrent deletes of the same booking resolve to exactly one success', async ({
    bookingClient,
    bookingCleanup,
    authToken,
  }) => {
    const { id } = await bookingClient.create(buildBooking());
    bookingCleanup.register(id);

    const [responseA, responseB] = await Promise.all([
      bookingClient.remove(id, authToken),
      bookingClient.remove(id, authToken),
    ]);
    bookingCleanup.unregister(id);

    const statuses = [responseA.status(), responseB.status()].sort();
    expect(statuses).toEqual([201, 405]);
    const after = await bookingClient.get(id);
    expect(after.status()).toBe(404);
  });
});
