import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import TokenPassCard, { computeEstSeconds, computeQueueMetrics, formatEstWait } from '../components/TokenPassCard.jsx';
import { DASHBOARD_THEMES, getSavedAdminTheme, setSavedAdminTheme } from '../theme.js';

const STATUS_BADGE = {
  waiting: { cls: 'bg-status-blue-container text-on-status-blue-container', label: 'Waiting' },
  serving: { cls: 'bg-status-teal-container text-on-status-teal-container', label: 'Serving' },
  completed: { cls: 'bg-status-green-container text-on-status-green-container', label: 'Completed' },
  cancelled: { cls: 'bg-status-red-container text-on-status-red-container', label: 'Cancelled' }
};

function StatusBadge({ status }) {
  const b = STATUS_BADGE[status] || STATUS_BADGE.waiting;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${b.cls}`}>
      {b.label}
    </span>
  );
}

function AnimatedNumber({ value }) {
  const [display, setDisplay] = useState(value);
  const [pop, setPop] = useState(false);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = Number(value) || 0;
    if (start === end) return undefined;
    prevRef.current = end;
    setPop(true);
    const duration = 320;
    const startTime = performance.now();
    let rafId;
    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(start + (end - start) * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setTimeout(() => setPop(false), 120);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <span className={`inline-block transition-transform duration-200 ${pop ? 'scale-110' : 'scale-100'}`}>
      {display}
    </span>
  );
}

function GlowCard({ as: Tag = 'section', id, className = '', innerClassName = '', innerStyle, activeTheme, children, ...props }) {
  const cardRef = useRef(null);
  const [hovered, setHovered] = useState(false);

  return (
    <Tag
      ref={cardRef}
      id={id}
      onMouseEnter={() => setHovered(true)}
      onMouseMove={(e) => {
        if (!cardRef.current) return;
        const rect = cardRef.current.getBoundingClientRect();
        cardRef.current.style.setProperty('--cx', `${e.clientX - rect.left}px`);
        cardRef.current.style.setProperty('--cy', `${e.clientY - rect.top}px`);
      }}
      onMouseLeave={() => setHovered(false)}
      className={`group relative rounded-[10px] p-[1.5px] bg-transparent shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-shadow duration-300 ease-out hover:shadow-[0_18px_38px_-8px_rgba(15,23,42,0.22),0_8px_18px_-4px_rgba(15,23,42,0.12)] ${className}`}
      {...props}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[10px] transition-opacity duration-300 ease-out"
        style={{
          opacity: hovered ? 1 : 0,
          background: `radial-gradient(280px circle at var(--cx, -999px) var(--cy, -999px), ${activeTheme.dot}88, transparent 70%)`
        }}
      />
      <div className={`relative z-10 bg-white rounded-[8.5px] h-full ${innerClassName}`} style={innerStyle}>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[8.5px] bg-black/[0.025] opacity-0 group-hover:opacity-100 transition-opacity duration-300 ease-out"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[8.5px] transition-opacity duration-300 ease-out"
          style={{
            opacity: hovered ? 1 : 0,
            background: `radial-gradient(320px circle at var(--cx, -999px) var(--cy, -999px), ${activeTheme.spot}, transparent 70%)`
          }}
        />
        <div className="relative z-10 h-full flex flex-col gap-inherit">{children}</div>
      </div>
    </Tag>
  );
}

export default function AdminDashboard() {
  const [state, setState] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  // Modals
  const [pauseOpen, setPauseOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState('Lunch Break');
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueForm, setIssueForm] = useState({ name: '', enrollment: '', purpose: 'Semester Tuition Fee' });
  const [previewTok, setPreviewTok] = useState(null);
  const [editTok, setEditTok] = useState(null);
  const [deleteTok, setDeleteTok] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [serverOffset, setServerOffset] = useState(0);
  const [themeId, setThemeId] = useState(() => getSavedAdminTheme());
  const [kpiGlowActive, setKpiGlowActive] = useState(false);
  const kpiBtnRefs = useRef([]);
  const searchInputRef = useRef(null);
  const activeTheme = DASHBOARD_THEMES[themeId] || DASHBOARD_THEMES.graphite;

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (pauseOpen || issueOpen || previewTok || editTok || deleteTok || historyOpen) return;
      if (e.key === 'ArrowRight' || (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A')) {
        e.preventDefault();
        handleCallNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevToken();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pauseOpen, issueOpen, previewTok, editTok, deleteTok, historyOpen]);

  const loadState = async () => {
    try {
      const data = await api.getState();
      if (data?.serverTime) {
        setServerOffset(data.serverTime - Date.now());
      }
      setState(data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadState();
    const timer = setInterval(loadState, 3000);
    let bc;
    try {
      bc = new BroadcastChannel('smartcampus_queue_v1');
      bc.onmessage = () => loadState();
    } catch {
      // ignore
    }
    return () => {
      clearInterval(timer);
      if (bc) bc.close();
    };
  }, []);

  const counter = state?.counter || {
    number: 'Counter 02',
    name: 'Tuition & Exam Fees',
    department: 'Accounts & Student Finance',
    location: 'Admin Block, Ground Floor, Wing B',
    hours: 'Mon–Sat • 09:30 AM – 04:30 PM',
    status: 'active',
    pauseReason: ''
  };
  const tokens = state?.tokens || [];
  const deletedHistory = state?.deletedHistory || [];

  const totalCount = tokens.length;
  const completedCount = tokens.filter((t) => t.status === 'completed').length;
  const inProgressCount = tokens.filter((t) => t.status === 'serving').length;
  const remainingCount = tokens.filter((t) => t.status === 'waiting').length;

  const serving = tokens.find((t) => t.status === 'serving');
  const perTokenSec = Math.max(10, Number(counter?.avgWaitSeconds || 240));
  const serverNow = nowMs + serverOffset;
  const servingElapsedMs =
    counter?.status === 'active'
      ? Number(counter?.pausedElapsedMs || 0) + Math.max(0, serverNow - Number(counter?.servingStartedAt || serverNow))
      : Number(counter?.pausedElapsedMs || 0);
  const servingRemainingSec = serving ? Math.max(0, perTokenSec - Math.floor(servingElapsedMs / 1000)) : 0;

  useEffect(() => {
    if (!previewTok && (!serving || counter.status !== 'active')) return undefined;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [Boolean(previewTok), Boolean(serving), counter.status]);

  const q = search.trim().toLowerCase();
  const filtered = tokens.filter((t) => {
    const matchF =
      filter === 'all' ||
      (filter === 'in_progress'
        ? t.status === 'serving'
        : filter === 'remaining'
          ? t.status === 'waiting'
          : t.status === filter);
    const matchQ =
      !q ||
      t.id.toLowerCase().includes(q) ||
      t.name.toLowerCase().includes(q) ||
      (t.enrollment || '').toLowerCase().includes(q);
    return matchF && matchQ;
  }).reverse();

  const filteredDeletedHistory = deletedHistory.filter((h) => {
    if (!q) return true;
    return (
      (h.id || '').toLowerCase().includes(q) ||
      (h.name || '').toLowerCase().includes(q) ||
      (h.enrollment || '').toLowerCase().includes(q) ||
      (h.reason || '').toLowerCase().includes(q)
    );
  });

  const handleOpenCounter = async () => {
    await api.updateCounter({ status: 'active', pauseReason: '' });
    await loadState();
  };

  const handleCloseCounter = async () => {
    await api.updateCounter({ status: 'closed' });
    await loadState();
  };

  const handlePauseToggle = async () => {
    if (counter.status === 'paused') {
      await api.updateCounter({ status: 'active', pauseReason: '' });
      await loadState();
    } else {
      setPauseOpen(true);
    }
  };

  const handleConfirmPause = async () => {
    await api.updateCounter({ status: 'paused', pauseReason });
    setPauseOpen(false);
    await loadState();
  };

  const handleCallNext = async () => {
    setState(await api.callNext());
  };

  const handlePrevToken = async () => {
    setState(await api.prevToken());
  };

  const handleResetQueue = async () => {
    setState(await api.resetQueue());
  };

  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    await api.createToken({
      name: issueForm.name.trim(),
      enrollment: issueForm.enrollment.trim().toUpperCase(),
      dept: 'Walk-in',
      purpose: issueForm.purpose
    });
    setIssueOpen(false);
    setIssueForm({ name: '', enrollment: '', purpose: 'Semester Tuition Fee' });
    await loadState();
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editTok) return;
    await api.updateToken(editTok.id, {
      name: editTok.name.trim(),
      enrollment: editTok.enrollment.trim().toUpperCase(),
      mobile: editTok.mobile.trim(),
      dept: editTok.dept,
      year: editTok.year,
      purpose: editTok.purpose,
      status: editTok.status
    });
    setEditTok(null);
    await loadState();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTok) return;
    await api.deleteToken(deleteTok.id);
    setDeleteTok(null);
    await loadState();
  };

  return (
    <div className={`min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row transition-colors duration-300 ${activeTheme.canvas}`}>
      {/* Expandable Floating Left Sidebar (Faivra-style collapsed icon rail -> full width on hover) */}
      <aside className={`group/sidebar w-full lg:fixed lg:left-3 lg:top-3 lg:bottom-3 lg:z-40 lg:w-[68px] lg:hover:w-[252px] shrink-0 ${activeTheme.sidebar} backdrop-blur-xl border border-white/80 lg:rounded-[24px] shadow-[0_8px_30px_rgba(15,23,42,0.08)] text-[#18181B] flex flex-col justify-between p-2.5 lg:py-3.5 lg:px-2.5 overflow-hidden transition-[width,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`}>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/10 px-1">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[10px] bg-[#141416] text-white flex items-center justify-center shrink-0 shadow-sm">
                <span className="material-symbols-outlined text-[20px]">school</span>
              </div>
              <div className="lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200 whitespace-nowrap overflow-hidden">
                <p className="font-title text-[16px] font-bold tracking-tight leading-tight text-[#141416]">SmartCampus</p>
                <p className="font-body text-[11px] text-[#71717A]">Admin Console</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Toggle sidebar menu"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden w-9 h-9 rounded-lg bg-black/5 flex items-center justify-center text-[#18181B]"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>
          </div>

          <div className={`${sidebarOpen ? 'flex' : 'hidden'} lg:flex flex-col gap-3`}>
            <nav aria-label="Admin Navigation" className="flex flex-col gap-1">
              <Link
                to="/admin/dashboard"
                className="flex items-center gap-3 px-2.5 py-2 rounded-[10px] bg-white text-[#141416] shadow-sm transition-all duration-200"
              >
                <span className="material-symbols-outlined text-[19px] shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>dashboard</span>
                <span className="font-body text-[13.5px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                  Counter Console
                </span>
              </Link>
            </nav>

            <div className="flex flex-col gap-1 pt-2.5 border-t border-black/10">
              <p className="font-label text-[10.5px] font-semibold text-[#8E8E93] uppercase tracking-[0.08em] px-2.5 h-4 whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                Queue Controls
              </p>

              <button
                type="button"
                onClick={handlePauseToggle}
                className="w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] text-[#52525B] hover:bg-black/[0.06] hover:text-[#141416] text-left transition-all duration-200"
              >
                <span className="material-symbols-outlined text-[19px] shrink-0">pause_circle</span>
                <span className="font-body text-[13.5px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                  {counter.status === 'paused' ? 'Resume Session' : 'Pause Session'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIssueOpen(true)}
                className="w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] text-[#52525B] hover:bg-black/[0.06] hover:text-[#141416] text-left transition-all duration-200"
              >
                <span className="material-symbols-outlined text-[19px] shrink-0">add_circle</span>
                <span className="font-body text-[13.5px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                  Issue New Token
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFilter(filter === 'deleted_history' ? 'all' : 'deleted_history');
                  setSidebarOpen(false);
                  document.getElementById('queue-management-section')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }}
                aria-pressed={filter === 'deleted_history'}
                className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] text-left transition-all duration-200 ${
                  filter === 'deleted_history'
                    ? 'bg-white text-[#141416] shadow-sm'
                    : 'text-[#52525B] hover:bg-black/[0.06] hover:text-[#141416]'
                }`}
              >
                <span className="material-symbols-outlined text-[19px] shrink-0">delete_history</span>
                <span className="font-body text-[13.5px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                  Deleted History
                </span>
              </button>

              <button
                type="button"
                onClick={handleResetQueue}
                className="w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] text-rose-600 hover:bg-rose-500/10 text-left transition-all duration-200"
              >
                <span className="material-symbols-outlined text-[19px] shrink-0">restart_alt</span>
                <span className="font-body text-[13.5px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                  Reset Queue
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="hidden lg:flex flex-col gap-1.5 pt-2.5 border-t border-black/10">
          <Link
            to="/admin/profile"
            className="flex items-center gap-3 px-2.5 py-2 rounded-[10px] text-[#52525B] hover:bg-black/[0.06] hover:text-[#141416] transition-all duration-200"
          >
            <span className="material-symbols-outlined text-[19px] shrink-0">person</span>
            <span className="font-body text-[13.5px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
              Admin Profile
            </span>
          </Link>
          <Link
            to="/admin/login"
            className="flex items-center gap-3 px-2.5 py-2.5 rounded-[10px] bg-[#141416] text-white hover:bg-[#27272A] shadow-sm transition-all duration-200"
          >
            <span className="material-symbols-outlined text-[19px] shrink-0">logout</span>
            <span className="font-body text-[13.5px] font-semibold whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
              Sign Out
            </span>
          </Link>
        </div>
      </aside>

      {/* Main Dashboard Content */}
      <main className="flex-1 min-h-0 p-gutter-md lg:py-5 lg:pr-5 lg:pl-[92px] flex flex-col gap-3.5 w-full lg:h-full lg:overflow-hidden">
        <GlowCard
          as="header"
          activeTheme={activeTheme}
          className="shrink-0"
          innerClassName="px-4 py-2.5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-headline text-[18px] font-bold leading-tight text-navy">
                {counter.number} — {counter.name}
              </h1>
              {counter.status === 'paused' ? (
                <span role="status" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-status-orange-container text-on-status-orange-container">
                  <span className="w-2 h-2 rounded-full bg-status-orange"></span>
                  <span className="font-label text-label-sm">Paused ({counter.pauseReason || 'Break'})</span>
                </span>
              ) : counter.status === 'closed' ? (
                <span role="status" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-status-red-container text-on-status-red-container">
                  <span className="w-2 h-2 rounded-full bg-status-red"></span>
                  <span className="font-label text-label-sm">Closed Counter</span>
                </span>
              ) : (
                <span role="status" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-status-green-container text-on-status-green-container">
                  <span className="w-2 h-2 rounded-full bg-status-green"></span>
                  <span className="font-label text-label-sm">Active Counter</span>
                </span>
              )}
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {counter.department} • {counter.location} • {counter.hours}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenCounter}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-[8px] bg-gradient-to-b from-[#22C55E] to-[#16A34A] border border-[#15803D] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_1px_2px_rgba(0,0,0,0.18)] hover:brightness-110 active:scale-[0.98] transition-all duration-150"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">play_circle</span>
              <span className="font-body text-[13px] font-semibold">Open Counter</span>
            </button>
            <button
              type="button"
              onClick={handleCloseCounter}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-[8px] bg-gradient-to-b from-[#EF4444] to-[#DC2626] border border-[#B91C1C] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_1px_2px_rgba(0,0,0,0.18)] hover:brightness-110 active:scale-[0.98] transition-all duration-150"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">lock</span>
              <span className="font-body text-[13px] font-semibold">Close Counter</span>
            </button>
          </div>
          </div>
        </GlowCard>

        {/* Overview KPI Strip (Joint compact 4-cell bar with shared pointer-light glow across adjacent cells) */}
        {(() => {
          const kpiCards = [
            { key: 'all', label: 'Total Tokens', count: totalCount },
            { key: 'completed', label: 'Completed Tokens', count: completedCount },
            { key: 'in_progress', label: 'In Progress', count: inProgressCount },
            { key: 'remaining', label: 'Remaining', count: remainingCount }
          ];
          return (
            <section
              aria-label="Queue Overview"
              onMouseEnter={() => setKpiGlowActive(true)}
              onMouseMove={(e) => {
                const sectionRect = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.setProperty('--sx', `${e.clientX - sectionRect.left}px`);
                e.currentTarget.style.setProperty('--sy', `${e.clientY - sectionRect.top}px`);
                kpiBtnRefs.current.forEach((btn) => {
                  if (!btn) return;
                  const rect = btn.getBoundingClientRect();
                  btn.style.setProperty('--gx', `${e.clientX - rect.left}px`);
                  btn.style.setProperty('--gy', `${e.clientY - rect.top}px`);
                });
              }}
              onMouseLeave={() => setKpiGlowActive(false)}
              className="relative shrink-0 w-full rounded-[10px] p-[1.5px] bg-transparent shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-shadow duration-300 ease-out hover:shadow-[0_18px_38px_-8px_rgba(15,23,42,0.22),0_8px_18px_-4px_rgba(15,23,42,0.12)]"
            >
              {/* Shared outer pointer-light border glow */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[10px] transition-opacity duration-300 ease-out"
                style={{
                  opacity: kpiGlowActive ? 1 : 0,
                  background: `radial-gradient(240px circle at var(--sx, -999px) var(--sy, -999px), ${activeTheme.dot}88, transparent 70%)`
                }}
              />
              <div className="relative z-10 bg-white rounded-[8.5px] overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EAE8E1]">
                {kpiCards.map((card, idx) => {
                  const isActive = filter === card.key;
                  return (
                    <button
                      key={card.key}
                      ref={(el) => { kpiBtnRefs.current[idx] = el; }}
                      type="button"
                      onClick={() => {
                        setFilter(card.key);
                        document.getElementById('queue-management-section')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      }}
                      aria-pressed={isActive}
                      className={`group relative text-left px-4 py-2.5 cursor-pointer transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none ${
                        isActive ? activeTheme.activeTab : 'bg-white hover:bg-black/[0.025]'
                      }`}
                    >
                      {/* Shared pointer-light surface glow across joined cells */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out"
                        style={{
                          opacity: kpiGlowActive ? 1 : 0,
                          background: `radial-gradient(220px circle at var(--gx, -999px) var(--gy, -999px), ${activeTheme.spot}, transparent 70%)`
                        }}
                      />
                      <span className="relative z-10 block font-body text-[11px] font-medium text-[#71717A] group-hover:text-[#3F3F46] transition-colors duration-300">
                        {card.label}
                      </span>
                      <span className="relative z-10 mt-0.5 block font-headline text-[19px] font-bold text-[#09090B] tabular-nums leading-tight">
                        <AnimatedNumber value={card.count} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })()}

        {/* Main 2-Column Workspace: Live Counter Status (Left) + Queue Management (Right) — Equal Size */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-stretch">
          {/* Live Counter Status */}
          <GlowCard
            activeTheme={activeTheme}
            className="h-full min-h-0"
            innerClassName="p-5 flex flex-col gap-3.5"
            innerStyle={{
              backgroundImage: 'radial-gradient(rgba(24, 24, 27, 0.075) 1px, transparent 1px)',
              backgroundSize: '18px 18px'
            }}
          >
            <div className="h-full flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                  {counter.status === 'active' && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                      counter.status === 'active'
                        ? 'bg-emerald-500'
                        : counter.status === 'paused'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    }`}
                  ></span>
                </span>
                <h2 className="font-title text-title-md text-navy">Live Counter Status</h2>
              </div>
              {serving && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-xs tabular-nums ${
                    counter.status === 'active'
                      ? 'bg-blue-50 text-[#1769E8] border border-blue-200/70'
                      : 'bg-orange-50 text-[#EA580C] border border-orange-200/70'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {counter.status === 'active' ? 'timer' : 'pause_circle'}
                  </span>
                  <span>
                    {counter.status === 'active' ? 'Next in ' : 'Paused '}
                    {formatEstWait(servingRemainingSec)}
                  </span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handlePrevToken}
                className="group/btn w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-[8px] bg-light-surface-container-low border border-light-outline-variant text-navy hover:bg-light-surface-container active:scale-[0.97] transition-all duration-150 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px] transition-transform duration-150 group-hover/btn:-translate-x-1" aria-hidden="true">arrow_back</span>
                <span className="font-label text-label-lg">Previous Token</span>
              </button>
              <button
                type="button"
                onClick={handleCallNext}
                className="group/btn w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-[8px] bg-status-green text-on-status-green shadow-sm hover:opacity-95 active:scale-[0.97] transition-all duration-150 disabled:opacity-50"
              >
                <span className="font-label text-label-lg">Call Next</span>
                <span className="material-symbols-outlined text-[18px] transition-transform duration-150 group-hover/btn:translate-x-1" aria-hidden="true">arrow_forward</span>
              </button>
            </div>

            <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-2.5 overflow-y-auto">
              {(() => {
                const radius = 44;
                const circumference = 2 * Math.PI * radius;
                const progress = serving ? Math.max(0, Math.min(1, servingRemainingSec / perTokenSec)) : 0;
                const dashOffset = circumference * (1 - progress);
                const ringColor = !serving ? '#CBD5E1' : counter.status === 'active' ? activeTheme.dot : '#EA580C';
                return (
                  <div className="relative w-[108px] h-[108px] flex items-center justify-center shrink-0">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                      <circle
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke="#E2E8F0"
                        strokeWidth="4.5"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke={ringColor}
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={dashOffset}
                        className="transition-[stroke-dashoffset,stroke] duration-500 ease-out"
                      />
                    </svg>
                    <div className="absolute inset-[10px] rounded-full bg-white/95 backdrop-blur-md border border-slate-100 shadow-[0_6px_18px_rgba(15,23,42,0.08)] flex flex-col items-center justify-center">
                      <span className="inline-flex items-center gap-1 font-label text-[9.5px] font-semibold tracking-[0.12em] text-[#71717A] uppercase leading-tight">
                        {serving && counter.status === 'active' && (
                          <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: activeTheme.dot }} />
                        )}
                        Serving
                      </span>
                      <span className="mt-0.5 font-headline text-[20px] font-bold text-[#09090B] tabular-nums leading-tight">
                        {serving ? serving.id : '—'}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="w-full">
                <p className="font-title text-title-md text-navy">{serving ? serving.name : 'No active student'}</p>
                {serving ? (
                  <div className="mt-2 bg-[#F8FAFC] border border-slate-100 rounded-xl p-3 grid grid-cols-2 gap-x-3 gap-y-2 text-left text-body-sm text-slate-500">
                    <div>
                      <span className="block font-label text-label-sm text-light-on-surface-variant">Enrollment</span>
                      <span className="font-mono text-navy">{serving.enrollment}</span>
                    </div>
                    <div>
                      <span className="block font-label text-label-sm text-light-on-surface-variant">Mobile</span>
                      <span className="font-mono text-navy">{serving.mobile || '—'}</span>
                    </div>
                    <div>
                      <span className="block font-label text-label-sm text-light-on-surface-variant">Department</span>
                      <span className="font-label text-navy">{serving.dept || '—'}</span>
                    </div>
                    <div>
                      <span className="block font-label text-label-sm text-light-on-surface-variant">Academic Year</span>
                      <span className="font-label text-navy">{serving.year || '—'}</span>
                    </div>
                    <div>
                      <span className="block font-label text-label-sm text-light-on-surface-variant">Purpose</span>
                      <span className="font-label text-navy">{serving.purpose}</span>
                    </div>
                    <div>
                      <span className="block font-label text-label-sm text-light-on-surface-variant">Time</span>
                      <span className="font-mono text-navy">{serving.time || '—'}</span>
                    </div>
                  </div>
                ) : (
                  <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                    Click Call Next to bring the next student to the counter.
                  </p>
                )}
              </div>
            </div>
            </div>
          </GlowCard>

          {/* Queue Management Table */}
          <GlowCard
            id="queue-management-section"
            activeTheme={activeTheme}
            className="h-full min-h-0"
            innerClassName="overflow-hidden flex flex-col"
            innerStyle={{
              backgroundImage: 'radial-gradient(rgba(24, 24, 27, 0.075) 1px, transparent 1px)',
              backgroundSize: '18px 18px'
            }}
          >
          <div className="h-full flex flex-col">
          <div className="px-5 py-4 border-b border-[#EAE8E1] flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <h2 className="font-title text-title-lg text-navy">Queue Management</h2>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex items-center">
                <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-[#71717A] absolute left-3 pointer-events-none">search</span>
                <input
                  ref={searchInputRef}
                  type="search"
                  placeholder="Search token or student..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="min-h-[38px] w-60 sm:w-64 pl-9 pr-16 py-1.5 rounded-[8px] bg-[#FAFAFA] hover:bg-white focus:bg-white border border-[#E2E0D8] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[13px] text-[#18181B] placeholder:text-[#71717A] focus:border-[#A1A1AA] focus:outline-none transition-colors duration-150"
                />
                <span aria-hidden="true" className="pointer-events-none absolute right-2 flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 text-[10px] font-medium text-[#71717A] bg-[#F4F4F5] border border-[#E4E4E7] rounded-[4px] leading-none">
                    Ctrl
                  </kbd>
                  <kbd className="px-1.5 py-0.5 text-[10px] font-medium text-[#71717A] bg-[#F4F4F5] border border-[#E4E4E7] rounded-[4px] leading-none">
                    K
                  </kbd>
                </span>
              </div>
              <div className="relative flex items-center">
                <select
                  aria-label="Filter queue by status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className="appearance-none min-h-[38px] pl-3.5 pr-9 py-1.5 rounded-[8px] bg-[#FAFAFA] hover:bg-white focus:bg-white border border-[#E2E0D8] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[13px] font-medium text-[#18181B] focus:border-[#A1A1AA] focus:outline-none transition-colors duration-150 cursor-pointer"
                >
                  <option value="all">All Statuses</option>
                  <option value="in_progress">In Progress</option>
                  <option value="remaining">Remaining</option>
                  <option value="waiting">Waiting</option>
                  <option value="serving">Serving</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="deleted_history">Deleted History ({deletedHistory.length})</option>
                </select>
                <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-[#71717A] absolute right-2.5 pointer-events-none">
                  expand_more
                </span>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 w-full overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-white/90 backdrop-blur-md">
                {filter === 'deleted_history' ? (
                  <tr className="border-b border-slate-100">
                    <th scope="col" className="px-5 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400">Token No.</th>
                    <th scope="col" className="px-5 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400">Name</th>
                    <th scope="col" className="px-5 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400">Reason</th>
                    <th scope="col" className="px-5 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">Time</th>
                  </tr>
                ) : (
                  <tr className="border-b border-slate-100">
                    <th scope="col" className="px-5 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400">Token No.</th>
                    <th scope="col" className="px-5 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400">Name</th>
                    <th scope="col" className="px-5 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400">Status</th>
                    <th scope="col" className="px-5 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">Actions</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filter === 'deleted_history' ? (
                  filteredDeletedHistory.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-8 text-center font-body text-body-sm text-slate-400">
                        No deleted tokens in history.
                      </td>
                    </tr>
                  ) : (
                    filteredDeletedHistory.map((h, idx) => (
                      <tr key={`${h.id}-${idx}`} className="hover:bg-slate-50/70 transition-colors duration-state-change">
                        <td className="px-4 py-3.5 font-mono text-mono-md text-slate-900 tabular-nums whitespace-nowrap">{h.id}</td>
                        <td className="px-5 py-3.5 font-title text-label-lg text-slate-900">{h.name}</td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm bg-status-red-container text-on-status-red-container">
                            {h.reason || 'Deleted'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-body-sm text-slate-500 tabular-nums">{h.time || '—'}</td>
                      </tr>
                    ))
                  )
                ) : (
                  filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70 transition-colors duration-state-change">
                    <td className="px-4 py-3.5 font-mono text-mono-md text-slate-900 tabular-nums whitespace-nowrap">{t.id}</td>
                    <td className="px-4 py-3.5 font-title text-label-lg text-slate-900">{t.name}</td>
                    <td className="px-4 py-3.5"><StatusBadge status={t.status} /></td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title="Preview token"
                          onClick={() => setPreviewTok(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-surface-container-low text-royal hover:bg-royal hover:text-on-royal font-label text-label-sm transition-colors duration-state-change"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">visibility</span>
                          <span>Preview</span>
                        </button>
                        <button
                          type="button"
                          title="Edit student token"
                          onClick={() => setEditTok({ ...t })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-surface-container-low text-navy hover:bg-navy hover:text-on-navy font-label text-label-sm transition-colors duration-state-change"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">edit</span>
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          title="Delete token"
                          onClick={() => setDeleteTok(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-status-red-container text-on-status-red-container hover:bg-status-red hover:text-on-status-red font-label text-label-sm transition-colors duration-state-change"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
                )}
              </tbody>
            </table>
          </div>
          </div>
          </GlowCard>
        </div>
      </main>

      {/* Modal: Pause Session */}
      {pauseOpen && (
        <div className="fixed inset-0 z-50 bg-navy/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest rounded-xl max-w-md w-full p-gutter-lg shadow-xl flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-navy">Pause Queue Session</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Select a reason to display to students while the counter is paused:
            </p>
            <div className="grid grid-cols-1 gap-2">
              {[
                { val: 'Lunch Break', label: 'Lunch' },
                { val: 'Staff Meeting', label: 'Meeting' },
                { val: 'Counter Busy', label: 'Busy' }
              ].map((opt) => (
                <label
                  key={opt.val}
                  className="flex items-center gap-3 p-3 rounded-lg border border-light-outline-variant cursor-pointer hover:bg-light-surface-container-low"
                >
                  <input
                    type="radio"
                    name="pauseReason"
                    value={opt.val}
                    checked={pauseReason === opt.val}
                    onChange={() => setPauseReason(opt.val)}
                    className="text-royal focus:ring-royal"
                  />
                  <span className="font-title text-label-lg text-navy">{opt.label}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPauseOpen(false)}
                className="min-h-[44px] px-4 rounded bg-light-surface-container-low text-navy font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPause}
                className="min-h-[44px] px-4 rounded bg-status-orange text-on-status-orange font-label text-label-lg"
              >
                Pause Counter
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Issue New Token */}
      {issueOpen && (
        <div className="fixed inset-0 z-50 bg-navy/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest rounded-xl max-w-md w-full p-gutter-lg shadow-xl flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-navy">Issue Walk-in Token</h2>
            <form onSubmit={handleIssueSubmit} className="flex flex-col gap-3">
              <input
                type="text"
                required
                placeholder="Student Full Name"
                value={issueForm.name}
                onChange={(e) => setIssueForm({ ...issueForm, name: e.target.value })}
                className="min-h-[44px] px-3 rounded border border-light-outline-variant text-body-md"
              />
              <input
                type="text"
                required
                placeholder="Enrollment No. (e.g. 2023MCA0991)"
                value={issueForm.enrollment}
                onChange={(e) => setIssueForm({ ...issueForm, enrollment: e.target.value })}
                className="min-h-[44px] px-3 rounded border border-light-outline-variant font-mono text-mono-md uppercase"
              />
              <select
                value={issueForm.purpose}
                onChange={(e) => setIssueForm({ ...issueForm, purpose: e.target.value })}
                className="min-h-[44px] px-3 rounded border border-light-outline-variant text-body-md"
              >
                <option value="Semester Tuition Fee">Semester Tuition Fee</option>
                <option value="Exam Form Fee">Exam Form Fee</option>
                <option value="Hostel & Mess Fee">Hostel &amp; Mess Fee</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIssueOpen(false)}
                  className="min-h-[44px] px-4 rounded bg-light-surface-container-low text-navy font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Issue Token
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Preview Token */}
      {previewTok && (() => {
        const liveTok = tokens.find((t) => t.id === previewTok.id) || previewTok;
        const { serving: prevServing, ahead: prevAhead, isTerminal: prevTerminal } = computeQueueMetrics(tokens, liveTok);
        return (
          <div className="fixed inset-0 z-50 bg-navy/50 flex items-center justify-center p-4">
            <div className="max-w-md w-full flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <span className="font-title text-title-md text-white">Student Phone Preview</span>
                <button
                  type="button"
                  aria-label="Close preview"
                  onClick={() => setPreviewTok(null)}
                  className="w-8 h-8 rounded-full bg-white text-navy shadow flex items-center justify-center hover:bg-light-surface-container-low"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
              <TokenPassCard
                token={liveTok}
                counter={counter}
                serving={prevServing}
                ahead={prevAhead}
                estSeconds={computeEstSeconds(
                  counter,
                  prevAhead,
                  prevTerminal,
                  nowMs + serverOffset,
                  Boolean(prevServing)
                )}
                isTerminal={prevTerminal}
              />
            </div>
          </div>
        );
      })()}

      {/* Modal: Edit Student Token */}
      {editTok && (
        <div className="fixed inset-0 z-50 bg-navy/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest rounded-xl max-w-md w-full p-gutter-lg shadow-xl flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-navy">Edit Token Details</h2>
              <button
                type="button"
                aria-label="Close edit modal"
                onClick={() => setEditTok(null)}
                className="w-8 h-8 rounded-full bg-light-surface-container-low flex items-center justify-center text-navy"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">Student Name</span>
                <input
                  type="text"
                  required
                  value={editTok.name}
                  onChange={(e) => setEditTok({ ...editTok, name: e.target.value })}
                  className="min-h-[42px] px-3 rounded border border-light-outline-variant text-body-md text-navy focus:border-royal focus:outline-none"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">Enrollment No.</span>
                  <input
                    type="text"
                    required
                    value={editTok.enrollment}
                    onChange={(e) => setEditTok({ ...editTok, enrollment: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant font-mono text-mono-md uppercase text-navy focus:border-royal focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">Mobile No.</span>
                  <input
                    type="tel"
                    maxLength={10}
                    value={editTok.mobile || ''}
                    onChange={(e) => setEditTok({ ...editTok, mobile: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant font-mono text-mono-md text-navy focus:border-royal focus:outline-none"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">Department</span>
                  <select
                    value={editTok.dept || 'MCA'}
                    onChange={(e) => setEditTok({ ...editTok, dept: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant text-body-md text-navy focus:border-royal focus:outline-none"
                  >
                    <option value="MCA">MCA</option>
                    <option value="B.Tech CSE">B.Tech CSE</option>
                    <option value="BCA">BCA</option>
                    <option value="MBA">MBA</option>
                    <option value="BBA">BBA</option>
                    <option value="B.Com">B.Com</option>
                    <option value="Walk-in">Walk-in</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">Academic Year</span>
                  <select
                    value={editTok.year || 'First Year'}
                    onChange={(e) => setEditTok({ ...editTok, year: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant text-body-md text-navy focus:border-royal focus:outline-none"
                  >
                    <option value="First Year">First Year</option>
                    <option value="Second Year">Second Year</option>
                    <option value="Third Year">Third Year</option>
                    <option value="Fourth Year">Fourth Year</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">Purpose</span>
                  <select
                    value={editTok.purpose}
                    onChange={(e) => setEditTok({ ...editTok, purpose: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant text-body-md text-navy focus:border-royal focus:outline-none"
                  >
                    <option value="Semester Tuition Fee">Semester Tuition Fee</option>
                    <option value="Exam Form Fee">Exam Form Fee</option>
                    <option value="Hostel & Mess Fee">Hostel &amp; Mess Fee</option>
                    <option value="Library / Lab Fee">Library / Lab Fee</option>
                    <option value="Bonafide / Certificate Fee">Bonafide / Certificate Fee</option>
                    <option value="Scholarship / Fee Receipt">Scholarship / Fee Receipt</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">Status</span>
                  <select
                    value={editTok.status}
                    onChange={(e) => setEditTok({ ...editTok, status: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant text-body-md text-navy focus:border-royal focus:outline-none"
                  >
                    <option value="waiting">Waiting</option>
                    <option value="serving">Serving</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTok(null)}
                  className="min-h-[44px] px-4 rounded bg-light-surface-container-low text-navy font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Delete Token Confirmation */}
      {deleteTok && (
        <div className="fixed inset-0 z-50 bg-navy/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest rounded-xl max-w-sm w-full p-gutter-lg shadow-xl flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-navy">Delete token from queue?</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Token {deleteTok.id} ({deleteTok.name}) will be removed from the active queue and moved to Deleted History.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTok(null)}
                className="min-h-[44px] px-4 rounded bg-light-surface-container-low text-navy font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="min-h-[44px] px-4 rounded bg-status-red text-on-status-red font-label text-label-lg"
              >
                Delete Token
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Deleted History */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 bg-navy/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest rounded-xl max-w-lg w-full p-gutter-lg shadow-xl flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-navy">Deleted &amp; Cancelled History</h2>
              <button
                type="button"
                aria-label="Close history"
                onClick={() => setHistoryOpen(false)}
                className="w-8 h-8 rounded-full bg-light-surface-container-low flex items-center justify-center text-navy"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="flex flex-col divide-y divide-light-outline-variant/40 max-h-72 overflow-y-auto">
              {deletedHistory.length === 0 ? (
                <p className="py-4 text-center font-body text-body-sm text-light-on-surface-variant">
                  No deleted or cancelled tokens yet.
                </p>
              ) : (
                deletedHistory.map((h, i) => (
                  <div key={`${h.id}-${i}`} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-title text-label-lg text-navy">{h.id} — {h.name}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">{h.reason} • {h.purpose}</p>
                    </div>
                    <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">{h.time}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
