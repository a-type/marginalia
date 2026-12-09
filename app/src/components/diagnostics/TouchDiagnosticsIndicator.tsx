import cls from './TouchDiagnosticsIndicator.module.css';
import { useTouchDiagnostics } from './TouchDiagnosticsControls';

export function TouchDiagnosticsIndicator() {
  const { running, gestureCount, missCount } = useTouchDiagnostics();
  if (!running) return null;
  return (
    <div className={cls.indicator} aria-hidden>
      {/* Remounting on each miss replays the flash animation. */}
      <span
        key={missCount}
        className={cls.label}
        data-flash={missCount > 0 || undefined}
      >
        touch {gestureCount} · miss {missCount}
      </span>
    </div>
  );
}
