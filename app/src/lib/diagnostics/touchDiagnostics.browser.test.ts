import { afterEach, expect, it } from 'vitest';
import {
  finishTouchDiagnostics,
  resumeTouchDiagnostics,
  startTouchDiagnostics,
} from './touchDiagnostics';

afterEach(() => {
  finishTouchDiagnostics();
});

async function drag(viewport: HTMLElement) {
  const touch = (y: number) =>
    new Touch({
      identifier: 1,
      target: viewport,
      clientX: 10,
      clientY: y,
    });
  viewport.dispatchEvent(
    new TouchEvent('touchstart', { bubbles: true, touches: [touch(150)] }),
  );
  viewport.dispatchEvent(
    new TouchEvent('touchmove', { bubbles: true, touches: [touch(50)] }),
  );
  viewport.dispatchEvent(
    new TouchEvent('touchend', { bubbles: true, touches: [] }),
  );
  await new Promise(requestAnimationFrame);
}

it('records the mode and measured scroll range for each gesture in a mixed-mode capture', async () => {
  const area = document.createElement('div');
  area.dataset.readerScrollArea = '';
  const viewport = document.createElement('div');
  viewport.dataset.scrollDirection = 'vertical';
  viewport.dataset.readerScrollMode = 'full';
  viewport.style.cssText = 'height:200px;overflow-y:scroll';
  const content = document.createElement('div');
  content.style.height = '3000000px';
  viewport.append(content);
  area.append(viewport);
  document.body.append(area);

  try {
    startTouchDiagnostics();
    const fullMax = viewport.scrollHeight - viewport.clientHeight;
    await drag(viewport);
    viewport.dataset.readerScrollMode = 'bounded';
    content.style.height = '3000px';
    const boundedMax = viewport.scrollHeight - viewport.clientHeight;
    await drag(viewport);

    const report = finishTouchDiagnostics()!;
    const modeIndex = report.summaryColumns.indexOf('scrollMode');
    const maxIndex = report.summaryColumns.indexOf('max');
    expect(report.summaries.map((row) => row[modeIndex])).toEqual([
      'full',
      'bounded',
    ]);
    expect(report.summaries.map((row) => row[maxIndex])).toEqual([
      fullMax,
      boundedMax,
    ]);
    expect(
      report.misses.map((miss) => miss.viewportBefore?.scrollMode),
    ).toEqual(['full', 'bounded']);
  } finally {
    area.remove();
  }
});

it('resumes an older recording without mislabeling earlier gestures as the current mode', async () => {
  localStorage.setItem(
    'margins:touch-diagnostics',
    JSON.stringify({
      startedAt: new Date().toISOString(),
      gestureCount: 1,
      misses: [],
      summaryColumns: [
        'path',
        'top',
        'idleMs',
        'durationMs',
        'fingerDy',
        'scrolled',
        'miss',
      ],
      summaries: [['/eng_msb/REV/14', 2646202, 1292, 938, -299, 0, 1]],
    }),
  );
  resumeTouchDiagnostics();
  const report = finishTouchDiagnostics()!;
  expect(report.summaries[0]).toHaveLength(report.summaryColumns.length);
  expect(
    report.summaries[0][report.summaryColumns.indexOf('scrollMode')],
  ).toBeNull();
  expect(report.summaries[0][report.summaryColumns.indexOf('max')]).toBeNull();
});
