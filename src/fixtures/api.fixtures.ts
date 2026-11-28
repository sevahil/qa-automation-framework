import { test as base, expect } from '@playwright/test';
import { BookingClient } from '../api/booking.client';
import { booker } from '../config/env';
import { BookingCleanup } from '../data/booking.factory';

interface ApiTestFixtures {
  bookingClient: BookingClient;
  bookingCleanup: BookingCleanup;
}

interface ApiWorkerFixtures {
  authToken: string;
}

export const test = base.extend<ApiTestFixtures, ApiWorkerFixtures>({
  authToken: [
    async ({ playwright }, use) => {
      const context = await playwright.request.newContext();
      try {
        const client = new BookingClient(context, booker.baseURL, booker.auth);
        await use(await client.auth());
      } finally {
        await context.dispose();
      }
    },
    { scope: 'worker' },
  ],
  bookingClient: async ({ request }, use) => {
    await use(new BookingClient(request, booker.baseURL, booker.auth));
  },
  bookingCleanup: async ({ bookingClient, authToken }, use) => {
    const cleanup = new BookingCleanup();
    try {
      await use(cleanup);
    } finally {
      await cleanup.cleanupAll(bookingClient, authToken);
    }
  },
});

export { expect };
