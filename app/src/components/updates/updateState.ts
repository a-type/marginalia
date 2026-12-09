import { useEffect } from 'react';
import { proxy, useSnapshot } from 'valtio';
import { registerSW } from 'virtual:pwa-register';

export const updateState = proxy({
  updateAvailable: false,
});

let check: (() => Promise<ServiceWorkerRegistration>) | undefined = undefined;

const update = registerSW({
  onNeedRefresh() {
    updateState.updateAvailable = true;
    console.log('Update available and ready to install');
  },
  onRegisteredSW(swUrl, registration) {
    console.log('Service worker registered', swUrl);
    if (registration) {
      check = () => registration.update();
      setInterval(
        () => {
          checkForUpdate().catch((error) => {
            console.error('Service worker update check failed', error);
          });
          // hourly
        },
        60 * 60 * 1000,
      );
    }
  },
  onRegisterError(error) {
    console.error('Service worker registration error', error);
  },
});

export async function updateApp(reload?: boolean) {
  await update(!!reload);
}

export async function checkForUpdate() {
  if (!check) throw new Error('Service worker is not registered');
  await check();
}

export function useIsUpdateAvailable() {
  return useSnapshot(updateState).updateAvailable;
}

export function usePollForUpdates(interval: number = 30_000) {
  const updateAvailable = useSnapshot(updateState).updateAvailable;

  useEffect(() => {
    const iv = setInterval(() => {
      checkForUpdate().catch((error) => {
        console.error('Service worker update check failed', error);
      });
    }, interval);
    return () => {
      clearInterval(iv);
    };
  }, [interval]);

  return updateAvailable;
}
