import type { SauceDemoConfig, SauceUser, SauceUserKey } from '../types';

const sharedPassword = 'secret_sauce';

const sauceUser = (username: SauceUserKey): SauceUser => ({
  username,
  password: sharedPassword,
});

export const buildSauceDemoConfig = (): SauceDemoConfig => ({
  baseURL: process.env.SAUCEDEMO_BASE_URL || 'https://www.saucedemo.com',
  users: {
    standard_user: sauceUser('standard_user'),
    locked_out_user: sauceUser('locked_out_user'),
    problem_user: sauceUser('problem_user'),
    performance_glitch_user: sauceUser('performance_glitch_user'),
    error_user: sauceUser('error_user'),
    visual_user: sauceUser('visual_user'),
  },
  products: [
    { name: 'Sauce Labs Backpack', price: 29.99 },
    { name: 'Sauce Labs Bike Light', price: 9.99 },
    { name: 'Sauce Labs Bolt T-Shirt', price: 15.99 },
    { name: 'Sauce Labs Fleece Jacket', price: 49.99 },
    { name: 'Sauce Labs Onesie', price: 7.99 },
    { name: 'Test.allTheThings() T-Shirt (Red)', price: 15.99 },
  ],
  sortOptions: ['Name (A to Z)', 'Name (Z to A)', 'Price (low to high)', 'Price (high to low)'],
  taxRate: 0.08,
  timeouts: { action: 15000, navigation: 30000, expect: 10000 },
});
