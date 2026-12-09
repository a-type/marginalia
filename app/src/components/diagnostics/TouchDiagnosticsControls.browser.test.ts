import { createElement, Fragment } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { useBoundedReaderScroll } from '../../lib/diagnostics/useBoundedReaderScroll';
import { TouchDiagnosticsControls } from './TouchDiagnosticsControls';

it('toggles the live reader setting, persists it across remounts, and restores normal mode', async () => {
  const key = 'margins:diagnostics:bounded-reader-scroll';
  const original = localStorage.getItem(key);
  localStorage.removeItem(key);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);

  function ReaderSetting() {
    const [bounded] = useBoundedReaderScroll();
    return createElement('div', {
      'data-test-reader-mode': bounded ? 'bounded' : 'full',
    });
  }

  const content = () =>
    createElement(
      Fragment,
      null,
      createElement(TouchDiagnosticsControls),
      createElement(ReaderSetting),
    );
  flushSync(() => root.render(content()));
  const toggle = page.getByRole('button', {
    name: 'Bounded scroll range (diagnostic)',
  });
  const mode = () =>
    container.querySelector<HTMLElement>('[data-test-reader-mode]')?.dataset
      .testReaderMode;

  try {
    await expect.element(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(mode()).toBe('full');
    await toggle.click();
    await expect.poll(mode).toBe('bounded');
    expect(localStorage.getItem(key)).toBe('true');

    flushSync(() => root.render(null));
    flushSync(() => root.render(content()));
    await expect.element(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(mode()).toBe('bounded');

    await toggle.click();
    await expect.poll(mode).toBe('full');
    expect(localStorage.getItem(key)).toBe('false');
  } finally {
    root.unmount();
    container.remove();
    if (original === null) localStorage.removeItem(key);
    else localStorage.setItem(key, original);
  }
});
