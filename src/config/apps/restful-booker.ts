import type { BookerConfig } from '../types';

export const buildBookerConfig = (): BookerConfig => ({
  baseURL: process.env.BOOKER_BASE_URL || 'https://restful-booker.herokuapp.com',
  auth: { username: 'admin', password: 'password123' },
  timeouts: { action: 15000, navigation: 30000, expect: 10000 },
});
