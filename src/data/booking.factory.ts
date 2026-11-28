import { randomBytes } from 'node:crypto';
import type { BookingClient } from '../api/booking.client';
import type { Booking } from '../api/models/booking';

let counter = 0;

const DAY_MS = 24 * 60 * 60 * 1000;

const formatDate = (date: Date): string => date.toISOString().slice(0, 10);

const uniqueSuffix = (): string => {
  counter += 1;
  return `${process.pid}${counter}${randomBytes(3).toString('hex')}`;
};

export const buildBooking = (overrides: Partial<Booking> = {}): Booking => {
  const suffix = uniqueSuffix();
  const checkin = new Date(Date.now() + 30 * DAY_MS);
  const checkout = new Date(checkin.getTime() + 5 * DAY_MS);
  return {
    firstname: `Fn${suffix}`,
    lastname: `Ln${suffix}`,
    totalprice: 100 + (counter % 900),
    depositpaid: counter % 2 === 0,
    bookingdates: { checkin: formatDate(checkin), checkout: formatDate(checkout) },
    additionalneeds: 'Breakfast',
    ...overrides,
  };
};

export class BookingCleanup {
  private readonly ids = new Set<number>();

  register(id: number): number {
    this.ids.add(id);
    return id;
  }

  unregister(id: number): void {
    this.ids.delete(id);
  }

  get registered(): readonly number[] {
    return [...this.ids];
  }

  async cleanupAll(client: BookingClient, token: string): Promise<void> {
    const pending = [...this.ids];
    this.ids.clear();
    await Promise.allSettled(pending.map((id) => client.remove(id, token)));
  }
}
