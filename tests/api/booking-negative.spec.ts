import type { APIResponse } from '@playwright/test';
import type { Booking } from '../../src/api/models/booking';
import { buildBooking, type BookingCleanup } from '../../src/data/booking.factory';
import { expect, test } from '../../src/fixtures';

const finding = (description: string): void => {
  test.info().annotations.push({ type: 'finding', description });
};

const trackCreated = async (
  response: APIResponse,
  cleanup: BookingCleanup,
): Promise<number | undefined> => {
  if (response.status() !== 200) return undefined;
  const body = (await response.json()) as { bookingid?: unknown };
  if (typeof body.bookingid !== 'number') return undefined;
  return cleanup.register(body.bookingid);
};

const withoutField = (field: keyof Booking): Record<string, unknown> => {
  const copy: Record<string, unknown> = { ...buildBooking() };
  delete copy[field];
  return copy;
};

test.describe('Booking negative behavior', () => {
  test('@regression missing lastname is rejected with 500 instead of 400', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    finding('POST /booking without lastname returns HTTP 500 instead of a 4xx validation error');

    const response = await bookingClient.createRaw(withoutField('lastname'));
    await trackCreated(response, bookingCleanup);

    expect(response.status()).toBe(500);
  });

  test('@regression empty body is rejected with 500 instead of 400', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    finding('POST /booking with an empty JSON object returns HTTP 500 instead of a 4xx error');

    const response = await bookingClient.createRaw({});
    await trackCreated(response, bookingCleanup);

    expect(response.status()).toBe(500);
  });

  test('@regression firstname as number is rejected with 500 instead of 400', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    finding('POST /booking with numeric firstname returns HTTP 500 instead of a 4xx error');

    const response = await bookingClient.createRaw({ ...buildBooking(), firstname: 12345 });
    await trackCreated(response, bookingCleanup);

    expect(response.status()).toBe(500);
  });

  test('@regression totalprice as string is accepted and silently stored as null', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    finding('POST /booking with totalprice "abc" returns 200 and stores totalprice as null');

    const response = await bookingClient.createRaw({ ...buildBooking(), totalprice: 'abc' });
    const id = await trackCreated(response, bookingCleanup);

    expect(response.status()).toBe(200);
    expect(id).toBeDefined();
    const stored = await bookingClient.get(id as number);
    expect(stored.status()).toBe(200);
    const body = (await stored.json()) as { totalprice: unknown };
    expect(body.totalprice).toBeNull();
  });

  test('@regression invalid date is accepted and stored as 0NaN-aN-aN', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    finding('POST /booking with an invalid checkin date returns 200 and stores "0NaN-aN-aN"');
    const booking = buildBooking();

    const response = await bookingClient.createRaw({
      ...booking,
      bookingdates: { checkin: 'not-a-date', checkout: booking.bookingdates.checkout },
    });
    const id = await trackCreated(response, bookingCleanup);

    expect(response.status()).toBe(200);
    expect(id).toBeDefined();
    const stored = await bookingClient.get(id as number);
    const body = (await stored.json()) as Booking;
    expect(body.bookingdates.checkin).toBe('0NaN-aN-aN');
  });

  test('@regression checkout before checkin is accepted without range validation', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    finding('POST /booking with checkout earlier than checkin returns 200 (no date range check)');
    const booking = buildBooking({
      bookingdates: { checkin: '2031-06-10', checkout: '2031-06-01' },
    });

    const response = await bookingClient.createRaw(booking);
    const id = await trackCreated(response, bookingCleanup);

    expect(response.status()).toBe(200);
    expect(id).toBeDefined();
    const stored = await bookingClient.get(id as number);
    const body = (await stored.json()) as Booking;
    expect(body.bookingdates).toEqual(booking.bookingdates);
  });

  test('@regression negative totalprice is accepted without validation', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    finding('POST /booking with totalprice -500 returns 200 (no lower bound validation)');

    const response = await bookingClient.createRaw(buildBooking({ totalprice: -500 }));
    const id = await trackCreated(response, bookingCleanup);

    expect(response.status()).toBe(200);
    expect(id).toBeDefined();
    const stored = await bookingClient.get(id as number);
    const body = (await stored.json()) as Booking;
    expect(body.totalprice).toBe(-500);
  });

  test('@regression malformed JSON body is rejected with 400', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    const response = await bookingClient.createRaw('{"firstname": "broken", ');
    await trackCreated(response, bookingCleanup);

    expect(response.status()).toBe(400);
  });
});
