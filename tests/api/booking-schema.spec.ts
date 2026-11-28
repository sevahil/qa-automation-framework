import {
  BookingIdSchema,
  BookingSchema,
  CreateBookingResponseSchema,
} from '../../src/api/models/booking';
import { buildBooking } from '../../src/data/booking.factory';
import { expect, test } from '../../src/fixtures';

test.describe('Booking response schema', () => {
  test('@regression create response matches CreateBookingResponse schema', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    const response = await bookingClient.createRaw(buildBooking());
    expect(response.status()).toBe(200);
    const payload = (await response.json()) as { bookingid: number };
    bookingCleanup.register(payload.bookingid);

    const parsed = CreateBookingResponseSchema.safeParse(payload);

    expect(parsed.success).toBe(true);
  });

  test('@regression get response matches Booking schema', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    const { id } = await bookingClient.create(buildBooking());
    bookingCleanup.register(id);

    const response = await bookingClient.get(id);

    expect(response.status()).toBe(200);
    expect(BookingSchema.safeParse(await response.json()).success).toBe(true);
  });

  test('@regression list elements match BookingId schema', async ({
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
    const rows = (await response.json()) as unknown[];
    expect(Array.isArray(rows)).toBe(true);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(BookingIdSchema.safeParse(row).success).toBe(true);
    }
  });
});
