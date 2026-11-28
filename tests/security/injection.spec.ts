import { booker } from '../../src/config/env';
import { assertAllowedHost } from '../../src/config/security-allowlist';
import { buildBooking } from '../../src/data/booking.factory';
import { expect, test } from '../../src/fixtures';

interface BookingIdRow {
  bookingid: number;
}

const finding = (description: string): void => {
  test.info().annotations.push({ type: 'finding', description });
};

test.describe('Restful Booker injection', () => {
  test.beforeEach(() => {
    assertAllowedHost(booker.baseURL);
  });

  test('@security FINDING: bracket-operator query parameter bypasses the exact-match filter and returns the unfiltered listing', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    const booking = buildBooking();
    const { id } = await bookingClient.create(booking);
    bookingCleanup.register(id);

    const exact = (await (
      await bookingClient.list({ firstname: booking.firstname })
    ).json()) as BookingIdRow[];
    expect(exact.map((row) => row.bookingid)).toEqual([id]);

    const operatorResponse = await bookingClient.list({ 'firstname[$ne]': booking.firstname });
    expect(operatorResponse.status()).toBe(200);
    const operator = (await operatorResponse.json()) as BookingIdRow[];

    expect(operator.length).toBeGreaterThan(exact.length);
    expect(operator.map((row) => row.bookingid)).toContain(id);
    finding(
      'firstname[$ne]=<value> is not validated: the filter is silently dropped and the full booking listing is returned, including the record the $ne operator should have excluded (operator syntax is not evaluated, so this is a filter bypass and not confirmed NoSQL operator injection)',
    );
  });

  test('@security FINDING: script and SQL payloads are stored verbatim', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    const firstname = '<script>alert(1)</script>';
    const lastname = "' OR 1=1--";
    const { id } = await bookingClient.create(buildBooking({ firstname, lastname }));
    bookingCleanup.register(id);

    const response = await bookingClient.get(id);

    expect(response.status()).toBe(200);
    const stored = (await response.json()) as { firstname: string; lastname: string };
    expect(stored.firstname).toBe(firstname);
    expect(stored.lastname).toBe(lastname);
    finding(
      'Input is persisted without validation or encoding; not exploitable on a JSON-only API but any HTML consumer of this data would inherit stored XSS',
    );
  });

  test('@security SQL injection string in a query filter matches nothing', async ({
    bookingClient,
  }) => {
    const response = await bookingClient.list({ firstname: "' OR 1=1--" });

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);
  });
});
