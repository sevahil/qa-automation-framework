export type EnvName = 'local' | 'ci';

export type AppName = 'saucedemo' | 'restful-booker';

export type SauceUserKey =
  | 'standard_user'
  | 'locked_out_user'
  | 'problem_user'
  | 'performance_glitch_user'
  | 'error_user'
  | 'visual_user';

export interface SauceUser {
  username: string;
  password: string;
}

export interface Product {
  name: string;
  price: number;
}

export interface Timeouts {
  action: number;
  navigation: number;
  expect: number;
}

export interface SauceDemoConfig {
  baseURL: string;
  users: Record<SauceUserKey, SauceUser>;
  products: Product[];
  sortOptions: string[];
  taxRate: number;
  timeouts: Timeouts;
}

export interface BookerConfig {
  baseURL: string;
  auth: { username: string; password: string };
  timeouts: Timeouts;
}

export interface SecurityConfig {
  allowedHosts: string[];
}
