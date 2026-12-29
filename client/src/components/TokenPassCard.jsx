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
  if (totalSeconds === null || totalSeconds === undefined) return 'Not Configured';
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function formatDurationLong(totalSeconds) {
  if (totalSeconds === null || totalSeconds === undefined) return 'Not Configured';
  const safe = Math.max(0, Math.round(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const parts = [];
  if (hrs > 0) parts.push(`${hrs} ${hrs === 1 ? 'Hour' : 'Hours'}`);
  if (mins > 0) parts.push(`${mins} ${mins === 1 ? 'Minute' : 'Minutes'}`);
  if (secs > 0 && hrs === 0) parts.push(`${secs} ${secs === 1 ? 'Second' : 'Seconds'}`);
  return parts.length > 0 ? parts.join(' ') : '0 Minutes';
}

export function formatClockIst(epochMs) {
  if (!epochMs) return '—';
  const d = new Date(epochMs);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
}

export function formatGeneratedAt(token) {
  const raw = token?.generatedAt || token?.createdAt;
  if (raw) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    }
  }
  return token?.time || '—';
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
  if (counter?.adminClosed) return null;
  if (isTerminal) return 0;
  const perTokenSec = Math.max(0, Number(counter?.avgServiceSeconds || 0));
  const previewDelaySec = Math.max(0, Number(counter?.previewDelaySteps || 0)) * perTokenSec;

  if (counter?.preOpenActive && counter?.scheduledOpenMs && nowMs < counter.scheduledOpenMs && counter?.status !== 'paused' && !hasServing) {
    const timeUntilOpen = Math.max(0, Math.ceil((counter.scheduledOpenMs - nowMs) / 1000));
    return timeUntilOpen + Math.max(0, ahead) * perTokenSec + previewDelaySec;
  }

  if (counter?.waitingForAdmin && counter?.scheduledOpenMs && nowMs >= counter.scheduledOpenMs && counter?.status === 'closed' && !hasServing) {
    const delaySec = Math.max(0, Math.floor((nowMs - counter.scheduledOpenMs) / 1000));
    return delaySec + Math.max(0, ahead) * perTokenSec + previewDelaySec;
  }

  if (counter?.status === 'closed') {
    return null;
  }

  if (ahead <= 0) return 0;
  if (perTokenSec <= 0) return null;

  if (!hasServing) {
    return Math.max(0, (ahead - 1) * perTokenSec + previewDelaySec);
  }
  const pausedMs = Number(counter?.pausedElapsedMs || 0);
  const startedAt = Number(counter?.servingStartedAt || nowMs);
  const elapsedMs =
    counter?.status === 'active' ? pausedMs + Math.max(0, nowMs - startedAt) : pausedMs;
  const currentServingRemaining = Math.max(0, perTokenSec - Math.floor(elapsedMs / 1000));
  return Math.max(0, (ahead - 1) * perTokenSec + currentServingRemaining + previewDelaySec);
}

export default function TokenPassCard({ token, counter, serving, ahead, estSeconds, isTerminal, loaded = true, nowMs = Date.now(), footer }) {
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
  } else if (themeKey === 'queue' && counter?.preOpenActive && !serving) {
    const openLabel = formatClockIst(counter?.scheduledOpenMs);
    const isAutoStart = counter?.autoStart === true;
    headerTheme = {
      ...HEADER_THEMES.queue,
      icon: 'schedule',
      title: isAutoStart ? 'COUNTER SCHEDULED' : `COUNTER WILL START AT ${openLabel}`,
      subtitle: isAutoStart
        ? `Your counter is scheduled to open at ${openLabel}.`
        : `Counter will start at ${openLabel}.`,
      pillText: isAutoStart ? 'Scheduled' : 'Not Started',
      pillColor: 'text-[#1769E8]',
      pillDot: 'bg-[#1769E8]',
      pillIcon: null
    };
  } else if (themeKey === 'queue' && counter?.status === 'closed' && counter?.waitingForAdmin) {
    const openLabel = formatClockIst(counter?.scheduledOpenMs);
    const delayMins = counter?.scheduledOpenMs
      ? Math.max(0, Math.floor((nowMs - counter.scheduledOpenMs) / 60000))
      : 0;
    headerTheme = {
      ...HEADER_THEMES.queue,
      bg: 'bg-[#EA580C]',
      icon: 'hourglass_top',
      title: 'WAITING FOR ADMIN START',
      subtitle:
        delayMins > 0
          ? `Scheduled ${openLabel} • COUNTER DELAYED BY ${delayMins} ${delayMins === 1 ? 'MINUTE' : 'MINUTES'}`
          : `Scheduled ${openLabel} • Waiting for admin to start`,
      pillText: 'Waiting',
      pillColor: 'text-[#D97706]',
      pillDot: 'bg-[#D97706]',
      pillIcon: null
    };
  } else if (themeKey === 'queue' && counter?.status === 'closed') {
    headerTheme = {
      ...HEADER_THEMES.queue,
      bg: 'bg-[#DC2626]',
      icon: 'cancel',
      title: 'COUNTER CLOSED',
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
      pillText: 'Active',
      pillColor: 'text-[#16A34A]',
      pillDot: 'bg-[#16A34A]',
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

      <div className="px-4 py-6 text-center border-b border-dashed border-light-outline-variant">
        <p className="font-label text-label-md text-light-on-surface-variant mb-1">Your Token Number</p>
        <h1 className="font-headline text-[48px] sm:text-[52px] leading-none font-bold text-navy tabular-nums tracking-tight">
          {token ? token.id : '—'}
        </h1>
        <p className="font-title text-title-md text-light-on-surface-variant mt-1">
          {token ? token.name : 'No active token'}
        </p>
      </div>

      <div className="p-4 sm:p-5 flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-x-5 gap-y-4">
          <div className="flex flex-col gap-1">
            <p className="font-label text-label-sm text-light-on-surface-variant">Mobile No.</p>
            <p className="font-mono text-mono-md text-navy tabular-nums">{token?.mobile || '—'}</p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-label text-label-sm text-light-on-surface-variant">Enrollment No.</p>
            <p className="font-mono text-mono-md text-navy tabular-nums">{token?.enrollment || '—'}</p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-label text-label-sm text-light-on-surface-variant">Department</p>
            <p className="font-label text-label-md text-navy">{token?.dept || '—'}</p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-label text-label-sm text-light-on-surface-variant">Academic Year</p>
            <p className="font-label text-label-md text-navy">{token?.year || '—'}</p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-label text-label-sm text-light-on-surface-variant">Purpose</p>
            <p className="font-label text-label-md text-navy">{token?.purpose || '—'}</p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-label text-label-sm text-light-on-surface-variant">Token Generated At</p>
            <p className="font-mono text-[12px] italic text-light-on-surface-variant tabular-nums">{token ? formatGeneratedAt(token) : '—'}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-gutter-sm bg-light-surface-container-low rounded-lg py-3.5 px-3 text-center">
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
            {(() => {
              let label;
              let tooltip;
              let small = false;
              const perTokenSec = Math.max(0, Number(counter?.avgServiceSeconds || 0));
              if (token?.status === 'serving') {
                label = 'Now Serving';
                small = true;
              } else if (counter?.status === 'closed' && !counter?.preOpenActive && !counter?.waitingForAdmin && !isTerminal) {
                label = 'Unavailable';
                tooltip = 'Waiting Time Unavailable';
                small = true;
              } else if (counter?.status === 'paused' && !isTerminal) {
                label = 'On Hold';
                tooltip = 'Estimated Time On Hold';
                small = true;
              } else if ((counter?.preOpenActive || counter?.waitingForAdmin) && !isTerminal && estSeconds !== null) {
                label = formatEstWait(estSeconds);
                tooltip = `Estimated Wait: ${formatDurationLong(estSeconds)}`;
              } else {
                label = formatEstWait(isTerminal ? 0 : estSeconds);
                if (label === 'Not Configured') small = true;
              }
              return (
                <p
                  title={tooltip}
                  className={`font-mono text-navy tabular-nums ${
                    small ? 'text-[12px] font-semibold leading-tight mt-0.5' : 'text-mono-lg whitespace-nowrap'
                  }`}
                >
                  {label}
                </p>
              );
            })()}
          </div>
        </div>

        <div className="flex flex-col gap-2 text-body-sm">
          {!isTerminal && counter?.preOpenActive && token?.estTurnAt && (
            <div className="flex items-center justify-between text-[12px] text-light-on-surface-variant">
              <span>Opens {formatClockIst(counter.scheduledOpenMs)} • Turn {formatClockIst(token.estTurnAt)}</span>
              <span className="font-label text-navy">Done {formatClockIst(token.estCompletionAt)}</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="font-body text-body-sm text-light-on-surface-variant">Counter Location</span>
            <span className="font-label text-label-md text-navy text-right">{counter?.location || 'Main Building'}</span>
          </div>
        </div>

        {footer}
      </div>
    </section>
  );
}
