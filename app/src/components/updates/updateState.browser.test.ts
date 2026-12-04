import { expect, it } from 'vitest';

import { updateApp, updateState } from './updateState';

it('loads and runs the update module in browser tests', async () => {
  expect(updateState.updateAvailable).toBe(false);
  await expect(updateApp()).resolves.toBeUndefined();
});
