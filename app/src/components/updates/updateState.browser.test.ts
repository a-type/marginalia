import { Provider } from '@a-type/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { RegisterSWOptions } from 'vite-plugin-pwa/types';
import { afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

import { UpdateControls } from './UpdateControls';
import { checkForUpdate, updateApp, updateState } from './updateState';

const registration = vi.hoisted(() => ({
  options: undefined as RegisterSWOptions | undefined,
  install: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('virtual:pwa-register', () => ({
  registerSW: (options: RegisterSWOptions) => {
    registration.options = options;
    return registration.install;
  },
}));

afterEach(() => {
  updateState.updateAvailable = false;
  vi.clearAllMocks();
  vi.useRealTimers();
});

it('checks immediately after registration and preserves the browser method receiver', async () => {
  await expect(checkForUpdate()).rejects.toThrow(
    'Service worker is not registered',
  );
  vi.useFakeTimers();
  const check = vi.fn(function (this: ServiceWorkerRegistration) {
    expect(this).toBe(worker);
    return Promise.resolve(this);
  });
  const worker: Partial<ServiceWorkerRegistration> = { update: check };
  registration.options?.onRegisteredSW?.(
    '/sw.js',
    worker as ServiceWorkerRegistration,
  );

  await checkForUpdate();
  expect(check).toHaveBeenCalledOnce();

  const failure = new Error('Offline');
  check.mockRejectedValueOnce(failure);
  await expect(checkForUpdate()).rejects.toBe(failure);
});

it('passes the reload request to the existing service worker updater', async () => {
  await updateApp(true);
  expect(registration.install).toHaveBeenCalledWith(true);
});

it('shows a manual install button only after an update is ready and surfaces check failures', async () => {
  vi.useFakeTimers();
  const checkUpdate = vi.fn<ServiceWorkerRegistration['update']>();
  const worker: Partial<ServiceWorkerRegistration> = { update: checkUpdate };
  checkUpdate.mockResolvedValue(worker as ServiceWorkerRegistration);
  registration.options?.onRegisteredSW?.(
    '/sw.js',
    worker as ServiceWorkerRegistration,
  );
  vi.useRealTimers();

  const client = new QueryClient();
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  root.render(
    createElement(
      QueryClientProvider,
      { client },
      createElement(Provider, { disableParticles: true, manifestPath: false }),
      createElement(UpdateControls),
    ),
  );

  try {
    const check = page.getByRole('button', { name: 'Check for updates' });
    const install = page.getByRole('button', { name: 'Update and reload' });
    await expect.element(check).toBeVisible();
    await expect.element(install).not.toBeInTheDocument();

    await check.click();
    await expect.poll(() => checkUpdate.mock.calls.length).toBe(1);
    await expect
      .element(page.getByRole('status'))
      .toHaveTextContent('Check complete.');

    checkUpdate.mockRejectedValueOnce(new Error('Offline'));
    await check.click();
    await expect
      .element(page.getByText(/Could not check for updates\./))
      .toBeVisible();
    expect(container.textContent).not.toContain('Could not check for updates.');

    registration.options?.onNeedRefresh?.();
    await expect.element(install).toBeVisible();
    expect(registration.install).not.toHaveBeenCalled();
    await install.click();
    await expect.poll(() => registration.install.mock.calls).toEqual([[true]]);
  } finally {
    root.unmount();
    container.remove();
    client.clear();
  }
});
