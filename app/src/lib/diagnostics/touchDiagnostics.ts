// Opt-in diagnostics for reader viewport touches that fail to scroll.
// Gestures are classified on touchend; misses capture a timeline of
// programmatic scroll writes, long tasks, and DOM churn around them.

const STORAGE_KEY = 'margins:touch-diagnostics';
const CONTEXT_MS = 1500;
const MISS_MIN_FINGER_PX = 48;
const MISS_MAX_SCROLL_PX = 8;
const MAX_MISSES = 50;
const MAX_RECENT_GESTURES = 50;
const MAX_TIMELINE = 2000;
const MAX_SUMMARIES = 3000;

type ViewportState = {
  top: number;
  max: number;
  clientHeight: number;
  overflowY: string;
  touchAction: string;
  scrollMode: 'book' | 'bounded' | 'full' | null;
};

type TimelineEntry = { t: number; kind: string } & Record<string, unknown>;

type ActiveGesture = {
  start: number;
  /** Milliseconds since the reader viewport last scrolled; null if it never did. */
  idleMs: number | null;
  handlerDelay: number;
  x: number;
  y: number;
  relY: number | null;
  target: string;
  targetInViewport: boolean;
  hitChain: string[];
  hitInViewport: boolean;
  viewportBefore: ViewportState | null;
  docTopBefore: number;
  moves: number;
  cancelableMoves: number;
  maxDy: number;
  fingerDy: number;
  viewportScrolls: number;
  otherScrolls: string[];
  multiTouch: boolean;
  targetRemoved: boolean;
  selectionChanged: boolean;
  contextMenu: boolean;
};

export type TouchGestureRecord = ActiveGesture & {
  end: number;
  endType: string;
  scrolled: number | null;
  viewportAfter: ViewportState | null;
  docTopAfter: number;
  selection?: string;
  activeElement: string;
  path: string;
  miss: boolean;
  context?: TimelineEntry[];
  previousGestures?: Pick<
    TouchGestureRecord,
    'start' | 'end' | 'fingerDy' | 'scrolled'
  >[];
};

/** Columns are named in the report's summaryColumns. */
type GestureSummary = [
  string,
  number | null,
  number | null,
  number,
  number,
  number | null,
  0 | 1,
  ViewportState['scrollMode'],
  number | null,
];

type PersistedSession = {
  startedAt: string;
  gestureCount: number;
  misses: TouchGestureRecord[];
  summaryColumns: string[];
  summaries: GestureSummary[];
};

export type TouchDiagnosticsSnapshot = {
  running: boolean;
  gestureCount: number;
  missCount: number;
};

export type TouchDiagnosticsReport = PersistedSession & {
  finishedAt: string;
  environment: Record<string, unknown>;
  recentGestures: TouchGestureRecord[];
};

let session: PersistedSession | null = null;
let snapshot: TouchDiagnosticsSnapshot = {
  running: false,
  gestureCount: 0,
  missCount: 0,
};
const listeners = new Set<() => void>();
let cleanups: (() => void)[] = [];
let timeline: TimelineEntry[] = [];
let recentGestures: TouchGestureRecord[] = [];
let current: ActiveGesture | null = null;
let currentTarget: EventTarget | null = null;
let lastViewportScroll: number | null = null;

export function subscribeTouchDiagnostics(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTouchDiagnosticsSnapshot() {
  return snapshot;
}

function emit() {
  snapshot = {
    running: session !== null,
    gestureCount: session?.gestureCount ?? 0,
    missCount: session?.misses.length ?? 0,
  };
  listeners.forEach((listener) => listener());
}

function persist() {
  if (!session) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage may be full; keep the in-memory session.
  }
}

export function startTouchDiagnostics() {
  if (session) return;
  session = {
    startedAt: new Date().toISOString(),
    gestureCount: 0,
    misses: [],
    summaryColumns: [
      'path',
      'top',
      'idleMs',
      'durationMs',
      'fingerDy',
      'scrolled',
      'miss',
      'scrollMode',
      'max',
    ],
    summaries: [],
  };
  persist();
  install();
  emit();
}

/** Resumes a session that was running when the page was last unloaded. */
export function resumeTouchDiagnostics() {
  if (session || typeof window === 'undefined') return;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return;
    session = JSON.parse(stored) as PersistedSession;
    if (session.summaryColumns.length === 7) {
      session.summaryColumns.push('scrollMode', 'max');
      session.summaries.forEach((summary) => summary.push(null, null));
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  install();
  emit();
}

export function finishTouchDiagnostics(): TouchDiagnosticsReport | null {
  if (!session) return null;
  const report: TouchDiagnosticsReport = {
    ...session,
    finishedAt: new Date().toISOString(),
    environment: {
      userAgent: navigator.userAgent,
      devicePixelRatio,
      standalone: matchMedia('(display-mode: standalone)').matches,
      innerWidth,
      innerHeight,
    },
    recentGestures,
  };
  uninstall();
  session = null;
  localStorage.removeItem(STORAGE_KEY);
  emit();
  return report;
}

function now() {
  return Math.round(performance.now());
}

function getViewport() {
  return document.querySelector<HTMLElement>(
    '[data-reader-scroll-area] [data-scroll-direction]',
  );
}

function describe(node: unknown) {
  if (!(node instanceof Element))
    return node instanceof Node ? node.nodeName : String(node);
  const className =
    typeof node.className === 'string' && node.className.trim()
      ? '.' + node.className.trim().split(/\s+/).slice(0, 2).join('.')
      : '';
  return (
    node.nodeName.toLowerCase() + (node.id ? `#${node.id}` : '') + className
  );
}

function shortStack() {
  return new Error().stack
    ?.split('\n')
    .slice(3, 8)
    .map((line) => line.trim())
    .join(' | ');
}

function readViewport(viewport = getViewport()): ViewportState | null {
  if (!viewport) return null;
  const style = getComputedStyle(viewport);
  return {
    top: Math.round(viewport.scrollTop),
    max: viewport.scrollHeight - viewport.clientHeight,
    clientHeight: viewport.clientHeight,
    overflowY: style.overflowY,
    touchAction: style.touchAction,
    scrollMode:
      viewport.dataset.readerScrollMode === 'book'
        ? 'book'
        : viewport.dataset.readerScrollMode === 'bounded'
          ? 'bounded'
          : viewport.dataset.readerScrollMode === 'full'
            ? 'full'
            : null,
  };
}

function record(kind: string, details: Record<string, unknown> = {}) {
  timeline.push({ t: now(), kind, duringTouch: current !== null, ...details });
  if (timeline.length > MAX_TIMELINE) timeline.splice(0, MAX_TIMELINE / 4);
}

function listen<TType extends keyof WindowEventMap>(
  target: Window | Document,
  type: TType,
  listener: (event: WindowEventMap[TType]) => void,
) {
  const options = { capture: true, passive: true };
  target.addEventListener(type, listener as EventListener, options);
  cleanups.push(() =>
    target.removeEventListener(type, listener as EventListener, options),
  );
}

function install() {
  timeline = [];
  recentGestures = [];
  current = null;
  installScrollHooks();
  installObservers();
  listen(document, 'scroll', onScroll);
  listen(document, 'selectionchange', () => {
    if (current) current.selectionChanged = true;
  });
  listen(window, 'contextmenu', () => {
    if (current) current.contextMenu = true;
    record('contextmenu');
  });
  listen(window, 'touchstart', onTouchStart);
  listen(window, 'touchmove', onTouchMove);
  listen(window, 'touchend', onTouchEnd);
  listen(window, 'touchcancel', onTouchEnd);
}

function uninstall() {
  cleanups.reverse().forEach((cleanup) => cleanup());
  cleanups = [];
  current = null;
  currentTarget = null;
  lastViewportScroll = null;
}

function installScrollHooks() {
  const descriptor = Object.getOwnPropertyDescriptor(
    Element.prototype,
    'scrollTop',
  );
  const get = descriptor?.get;
  const set = descriptor?.set;
  if (descriptor && get && set) {
    Object.defineProperty(Element.prototype, 'scrollTop', {
      ...descriptor,
      set(this: Element, value: number) {
        if (this !== getViewport()) return set.call(this, value);
        const before = get.call(this) as number;
        set.call(this, value);
        record('scrollTop-write', {
          before: Math.round(before),
          requested: Math.round(value),
          after: Math.round(get.call(this) as number),
          stack: shortStack(),
        });
      },
    });
    cleanups.push(() =>
      Object.defineProperty(Element.prototype, 'scrollTop', descriptor),
    );
  }

  for (const method of ['scrollTo', 'scrollBy', 'scrollIntoView'] as const) {
    const original = Element.prototype[method] as (
      this: Element,
      ...args: unknown[]
    ) => void;
    const patched = function (this: Element, ...args: unknown[]) {
      const viewport = getViewport();
      if (
        this === viewport ||
        (method === 'scrollIntoView' && viewport?.contains(this))
      )
        record(method, { target: describe(this), stack: shortStack() });
      original.apply(this, args);
    };
    Object.assign(Element.prototype, { [method]: patched });
    cleanups.push(() =>
      Object.assign(Element.prototype, { [method]: original }),
    );
  }
}

function installObservers() {
  if (
    typeof PerformanceObserver !== 'undefined' &&
    PerformanceObserver.supportedEntryTypes.includes('longtask')
  ) {
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        record('longtask', {
          start: Math.round(entry.startTime),
          duration: Math.round(entry.duration),
        });
    });
    observer.observe({ type: 'longtask' });
    cleanups.push(() => observer.disconnect());
  }

  const mutations = new MutationObserver((records) => {
    const root = document.querySelector('[data-reader-scroll-area]');
    let childList = 0;
    let attributes = 0;
    let removedTouchTarget = false;
    const targetNode = current ? currentTarget : null;
    for (const entry of records) {
      if (!root?.contains(entry.target)) continue;
      if (entry.type !== 'childList') {
        attributes++;
        continue;
      }
      childList++;
      if (targetNode instanceof Node)
        for (const node of entry.removedNodes)
          if (node === targetNode || node.contains(targetNode))
            removedTouchTarget = true;
    }
    if (!childList && !attributes) return;
    record('mutation', { childList, attributes, removedTouchTarget });
    if (removedTouchTarget && current) current.targetRemoved = true;
  });
  mutations.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [
      'style',
      'data-reader-chapter-loaded',
      'data-scrolling',
      'tabindex',
    ],
  });
  cleanups.push(() => mutations.disconnect());
}

function onScroll(event: Event) {
  if (event.target === getViewport()) {
    lastViewportScroll = now();
    if (current) current.viewportScrolls++;
    return;
  }
  const target = describe(
    event.target === document ? document.scrollingElement : event.target,
  );
  record('other-scroll', { target });
  current?.otherScrolls.push(target);
}

function onTouchStart(event: TouchEvent) {
  if (event.touches.length !== 1) {
    if (current) current.multiTouch = true;
    return;
  }
  const touch = event.touches[0];
  const viewport = getViewport();
  const hit = document.elementFromPoint(touch.clientX, touch.clientY);
  const hitChain: string[] = [];
  for (let node = hit; node && hitChain.length < 8; node = node.parentElement) {
    const touchAction = getComputedStyle(node).touchAction;
    hitChain.push(
      touchAction === 'auto'
        ? describe(node)
        : `${describe(node)} [touch-action: ${touchAction}]`,
    );
  }
  const bounds = viewport?.getBoundingClientRect();
  currentTarget = event.target;
  current = {
    start: now(),
    idleMs: lastViewportScroll === null ? null : now() - lastViewportScroll,
    handlerDelay: Math.round(performance.now() - event.timeStamp),
    x: Math.round(touch.clientX),
    y: Math.round(touch.clientY),
    relY:
      viewport && bounds
        ? Number(
            ((touch.clientY - bounds.top) / viewport.clientHeight).toFixed(2),
          )
        : null,
    target: describe(event.target),
    targetInViewport:
      event.target instanceof Node && !!viewport?.contains(event.target),
    hitChain,
    hitInViewport: !!hit && !!viewport?.contains(hit),
    viewportBefore: readViewport(viewport),
    docTopBefore: document.scrollingElement?.scrollTop ?? 0,
    moves: 0,
    cancelableMoves: 0,
    maxDy: 0,
    fingerDy: 0,
    viewportScrolls: 0,
    otherScrolls: [],
    multiTouch: false,
    targetRemoved: false,
    selectionChanged: false,
    contextMenu: false,
  };
}

function onTouchMove(event: TouchEvent) {
  const touch = event.touches.item(0);
  if (!current || !touch) return;
  current.moves++;
  if (event.cancelable) current.cancelableMoves++;
  current.fingerDy = Math.round(touch.clientY - current.y);
  current.maxDy = Math.max(current.maxDy, Math.abs(current.fingerDy));
}

function onTouchEnd(event: TouchEvent) {
  if (!current || event.touches.length) return;
  const gesture = current;
  current = null;
  currentTarget = null;
  const end = now();
  // Let the final scroll frame land before measuring.
  requestAnimationFrame(() => classify(gesture, end, event.type));
}

function classify(gesture: ActiveGesture, end: number, endType: string) {
  if (!session) return;
  const viewportAfter = readViewport();
  const before = gesture.viewportBefore;
  const { fingerDy } = gesture;
  const scrolled =
    before && viewportAfter ? viewportAfter.top - before.top : null;
  // A finger moving up scrolls toward the end; ignore legitimate edges.
  const atEdge =
    !!before &&
    ((fingerDy < 0 && before.top >= before.max - 1) ||
      (fingerDy > 0 && before.top <= 0));
  const miss =
    !gesture.multiTouch &&
    gesture.maxDy >= MISS_MIN_FINGER_PX &&
    gesture.viewportScrolls === 0 &&
    (scrolled === null || Math.abs(scrolled) <= MISS_MAX_SCROLL_PX) &&
    !atEdge;
  const entry: TouchGestureRecord = {
    ...gesture,
    end,
    endType,
    scrolled,
    viewportAfter,
    docTopAfter: document.scrollingElement?.scrollTop ?? 0,
    selection: String(getSelection() ?? '').slice(0, 40) || undefined,
    activeElement: describe(document.activeElement),
    path: location.pathname,
    miss,
  };
  if (miss) {
    entry.context = timeline.filter(
      (item) => item.t >= gesture.start - CONTEXT_MS && item.t <= end + 200,
    );
    entry.previousGestures = recentGestures.slice(-3).map((previous) => ({
      start: previous.start,
      end: previous.end,
      fingerDy: previous.fingerDy,
      scrolled: previous.scrolled,
    }));
    session.misses.push(entry);
    if (session.misses.length > MAX_MISSES) session.misses.shift();
    navigator.vibrate?.(60);
  }
  session.summaries.push([
    entry.path,
    entry.viewportBefore?.top ?? null,
    entry.idleMs,
    end - gesture.start,
    fingerDy,
    scrolled,
    entry.miss ? 1 : 0,
    before?.scrollMode ?? null,
    before?.max ?? null,
  ]);
  if (session.summaries.length > MAX_SUMMARIES) session.summaries.shift();
  recentGestures.push(entry);
  if (recentGestures.length > MAX_RECENT_GESTURES) recentGestures.shift();
  session.gestureCount++;
  persist();
  emit();
}
