import { Box, Button, Icon, Text } from '@a-type/ui';
import { useSyncExternalStore } from 'react';

import { m } from '#/paraglide/messages';
import {
  finishTouchDiagnostics,
  getTouchDiagnosticsSnapshot,
  startTouchDiagnostics,
  subscribeTouchDiagnostics,
  type TouchDiagnosticsReport,
} from '../../lib/diagnostics/touchDiagnostics';

export function useTouchDiagnostics() {
  return useSyncExternalStore(
    subscribeTouchDiagnostics,
    getTouchDiagnosticsSnapshot,
    getTouchDiagnosticsSnapshot,
  );
}

function downloadReport(report: TouchDiagnosticsReport) {
  const blob = new Blob([JSON.stringify(report, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `margins-touch-diagnostics-${report.finishedAt.replace(/[:.]/g, '-')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TouchDiagnosticsControls() {
  const { running, gestureCount, missCount } = useTouchDiagnostics();
  if (!running)
    return (
      <Button onClick={startTouchDiagnostics}>
        <Icon name="phone" />
        {m.touch_diagnostics_start()}
      </Button>
    );
  return (
    <Box col gap="sm">
      <Text>
        {m.touch_diagnostics_status({
          gestures: gestureCount,
          misses: missCount,
        })}
      </Text>
      <Button
        onClick={() => {
          const report = finishTouchDiagnostics();
          if (report) downloadReport(report);
        }}
      >
        <Icon name="download" />
        {m.touch_diagnostics_finish()}
      </Button>
    </Box>
  );
}
