import { mergeTests } from '@playwright/test';
import { test as apiTest } from './api.fixtures';
import { test as baseTest } from './base.fixtures';

export const test = mergeTests(baseTest, apiTest);

export { expect } from '@playwright/test';
