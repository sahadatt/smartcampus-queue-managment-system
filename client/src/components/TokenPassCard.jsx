const HEADER_THEMES = {
  queue: {
    bg: 'bg-[#1769E8]',
    icon: 'schedule',
    title: 'Token in Queue',
    subtitle: 'Please wait, your turn will be called soon.',
    pillText: 'Now Serving',
    pillColor: 'text-[#1769E8]',
    pillDot: 'bg-[#1769E8]',
    pillIcon: null
  },
  turn: {
    bg: 'bg-[#16A34A]',
    icon: 'notifications_active',
    title: "It's Your Turn!",
    subtitle: 'Please proceed to the counter.',
    pillText: 'Called',
    pillColor: 'text-[#16A34A]',
    pillDot: null,
    pillIcon: 'notifications_active'
  },
  completed: {
    bg: 'bg-[#626778]',
    icon: 'check_circle',
    title: 'Thank You!',
    subtitle: 'Your service has been completed successfully.',
    pillText: 'Completed',
    pillColor: 'text-[#626778]',
    pillDot: null,
    pillIcon: 'check_circle'
  },
  cancelled: {
    bg: 'bg-[#DC2626]',
    icon: 'cancel',
    title: 'Token Cancelled',
    subtitle: 'This token has been cancelled.',
    pillText: 'Cancelled',
    pillColor: 'text-[#DC2626]',
    pillDot: null,
    pillIcon: 'cancel'
  },
  reset: {
    bg: 'bg-[#626778]',
    icon: 'restart_alt',
    title: 'Queue Reset',
    subtitle: 'The queue has been reset. Please join again for a new token.',
    pillText: 'Reset',
    pillColor: 'text-[#626778]',
    pillDot: null,
    pillIcon: 'restart_alt'
  }
};

export const SECONDS_PER_TOKEN = 240;

export function formatEstWait(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function computeQueueMetrics(tokens, targetToken) {
  const serving = tokens.find((t) => t.status === 'serving');
  const statusOrder = { serving: 0, waiting: 1 };
  const activeQueue = tokens
    .filter((t) => t.status === 'serving' || t.status === 'waiting')
    .sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
  const isTerminal = !targetToken || targetToken.status === 'completed' || targetToken.status === 'cancelled';
  const idx = targetToken ? activeQueue.findIndex((t) => t.id === targetToken.id) : -1;
  const ahead = isTerminal || targetToken?.status === 'serving' || idx < 0 ? 0 : idx;
  return { serving, ahead, isTerminal };
}

export function computeEstSeconds(counter, ahead, isTerminal, nowMs = Date.now(), hasServing = true) {
  if (isTerminal || ahead <= 0) return 0;
  const perTokenSec = Math.max(10, Number(counter?.avgWaitSeconds || SECONDS_PER_TOKEN));
  if (!hasServing) return ahead * perTokenSec;
  const pausedMs = Number(counter?.pausedElapsedMs || 0);
  const startedAt = Number(counter?.servingStartedAt || nowMs);
  const elapsedMs =
    counter?.status === 'active' ? pausedMs + Math.max(0, nowMs - startedAt) : pausedMs;
  const currentServingRemaining = Math.max(0, perTokenSec - Math.floor(elapsedMs / 1000));
  return Math.max(0, (ahead - 1) * perTokenSec + currentServingRemaining);
}

export default function TokenPassCard({ token, counter, serving, ahead, estSeconds, isTerminal, loaded = true, footer }) {
  const themeKey =
    loaded && !token
      ? 'reset'
      : token?.status === 'serving'
        ? 'turn'
        : token?.status === 'completed'
          ? 'completed'
          : token?.status === 'cancelled'
            ? 'cancelled'
            : 'queue';
  let headerTheme = HEADER_THEMES[themeKey];

  if (themeKey === 'turn' && token?.id) {
    headerTheme = {
      ...headerTheme,
      subtitle: `Token ${token.id} — Please proceed to the counter.`
    };
  }

  if (themeKey === 'queue' && counter?.status === 'paused') {
    const reason = counter.pauseReason;
    headerTheme = {
      ...HEADER_THEMES.queue,
      bg: 'bg-[#EA580C]',
      icon: reason === 'Staff Meeting' ? 'groups' : reason === 'Counter Busy' ? 'hourglass_bottom' : 'pause_circle',
      title:
        reason === 'Staff Meeting'
          ? 'Queue Paused — Meeting'
          : reason === 'Counter Busy'
            ? 'Queue Paused — Counter Busy'
            : reason === 'Lunch Break'
              ? 'Queue Paused — Lunch Break'
              : `Queue Paused${reason ? ` — ${reason}` : ''}`,
      subtitle:
        reason === 'Staff Meeting'
          ? 'Counter paused for a meeting. Position preserved.'
          : reason === 'Counter Busy'
            ? 'Counter is currently busy. Position preserved.'
            : 'Your token position is preserved.',
      pillText: 'Paused',
      pillColor: 'text-[#D97706]',
      pillDot: 'bg-[#D97706]',
      pillIcon: null
    };
  } else if (themeKey === 'queue' && counter?.status === 'closed') {
    headerTheme = {
      ...HEADER_THEMES.queue,
      bg: 'bg-[#DC2626]',
      icon: 'cancel',
      title: 'Counter is Closed',
      subtitle: 'The fees counter is currently closed.',
      pillText: 'Closed',
      pillColor: 'text-[#DC2626]',
      pillDot: 'bg-[#DC2626]',
      pillIcon: null
    };
  } else if (themeKey === 'queue' && counter?.status === 'active' && !serving) {
    headerTheme = {
      ...HEADER_THEMES.queue,
      icon: 'schedule',
      title: 'Queue Not Started',
      subtitle: 'Counter is active. Waiting for the queue to start.',
      pillText: 'Not Started',
      pillColor: 'text-[#1769E8]',
      pillDot: 'bg-[#1769E8]',
      pillIcon: null
    };
  }

  return (
    <section className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-xl shadow-[0_4px_20px_-2px_rgba(15,41,92,0.08)] overflow-hidden">
      <div className={`${headerTheme.bg} text-white px-4 py-3.5 flex items-center justify-between gap-2.5 transition-colors duration-300`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="material-symbols-outlined text-[32px] shrink-0"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            {headerTheme.icon}
          </span>
          <div className="border-l border-white/30 pl-2.5 min-w-0">
            <p className="font-title text-title-md leading-tight">{headerTheme.title}</p>
            <p className="font-body text-[12px] leading-snug text-white/90">{headerTheme.subtitle}</p>
          </div>
        </div>
        <span
          role="status"
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white shadow-sm shrink-0 ${headerTheme.pillColor}`}
        >
          {headerTheme.pillIcon ? (
            <span
              className={`material-symbols-outlined text-[18px] ${themeKey === 'turn' ? 'animate-bell-ring' : ''}`}
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              {headerTheme.pillIcon}
            </span>
          ) : headerTheme.pillDot ? (
            <span className={`w-2 h-2 rounded-full ${headerTheme.pillDot}`}></span>
          ) : null}
          <span className="font-label text-label-sm font-semibold">{headerTheme.pillText}</span>
        </span>
      </div>

      <div className="px-gutter-lg py-gutter-lg text-center border-b border-dashed border-light-outline-variant">
        <p className="font-label text-label-md text-light-on-surface-variant mb-1">Your Token Number</p>
        <h1 className="font-headline text-display-lg-mobile text-navy tabular-nums tracking-tight">
          {token ? token.id : '—'}
        </h1>
        <p className="font-title text-title-md text-light-on-surface-variant mt-1">
          {token ? token.name : 'No active token'}
        </p>
      </div>

      <div className="p-gutter-lg flex flex-col gap-gutter-md">
        <div className="grid grid-cols-2 gap-x-gutter-md gap-y-3">
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Mobile No.</p>
            <p className="font-mono text-mono-md text-navy tabular-nums">{token?.mobile || '—'}</p>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Enrollment No.</p>
            <p className="font-mono text-mono-md text-navy tabular-nums">{token?.enrollment || '—'}</p>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Department</p>
            <p className="font-label text-label-md text-navy">{token?.dept || '—'}</p>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Academic Year</p>
            <p className="font-label text-label-md text-navy">{token?.year || '—'}</p>
          </div>
          <div className="col-span-2">
            <p className="font-label text-label-sm text-light-on-surface-variant">Purpose</p>
            <p className="font-label text-label-md text-navy">{token?.purpose || '—'}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-gutter-sm bg-light-surface-container-low rounded-lg p-3 text-center">
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Now Serving</p>
            <p className="font-mono text-mono-lg text-royal tabular-nums">{serving ? serving.id : '—'}</p>
          </div>
          <div className="border-x border-light-outline-variant/50">
            <p className="font-label text-label-sm text-light-on-surface-variant">Ahead</p>
            <p className="font-mono text-mono-lg text-navy tabular-nums">{isTerminal ? '0' : String(ahead)}</p>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Est. Wait</p>
            <p className="font-mono text-mono-lg text-navy tabular-nums whitespace-nowrap">
              {formatEstWait(isTerminal ? 0 : estSeconds)}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 text-body-sm">
          <div className="flex items-center justify-between">
            <span className="font-body text-body-sm text-light-on-surface-variant">Counter Location</span>
            <span className="font-label text-label-md text-navy text-right">{counter?.location || 'Admin Block, Ground Floor, Wing B'}</span>
          </div>
        </div>

        {footer}
      </div>
    </section>
  );
}
