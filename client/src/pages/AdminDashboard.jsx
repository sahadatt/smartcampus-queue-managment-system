import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, clearAdminToken, getAdminToken } from '../api.js';
import { subscribeQueueRealtime } from '../socket.js';
import {
  AdminAvatar,
  AdminEditProfileModal,
  CounterSettingsModal,
  LogoutConfirmModal
} from '../components/AdminAccountModals.jsx';
import AnimatedModal from '../components/AnimatedModal.jsx';
import TokenPassCard, { computeEstSeconds, computeQueueMetrics, formatEstWait, formatGeneratedAt } from '../components/TokenPassCard.jsx';

const QrGeneratorPage = lazy(() => import('../components/QrGeneratorPage.jsx'));
import {
  DASHBOARD_THEMES,
  getSavedAdminTheme,
  getSavedColorMode,
  setSavedAdminTheme,
  setSavedColorMode
} from '../theme.js';

const STATUS_BADGE = {
  waiting: {
    cls: 'bg-status-blue-container text-on-status-blue-container dark:bg-blue-500/20 dark:text-blue-300',
    label: 'Waiting'
  },
  serving: {
    cls: 'bg-status-teal-container text-on-status-teal-container dark:bg-teal-500/20 dark:text-teal-300',
    label: 'Serving'
  },
  completed: {
    cls: 'bg-status-green-container text-on-status-green-container dark:bg-emerald-500/20 dark:text-emerald-300',
    label: 'Completed'
  },
  cancelled: {
    cls: 'bg-status-red-container text-on-status-red-container dark:bg-rose-500/20 dark:text-rose-300',
    label: 'Cancelled'
  }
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

function DetailPlatesGrid({ items }) {
  return (
    <div className="mt-2.5 grid grid-cols-2 gap-2.5 text-left">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-[10px] bg-transparent border border-slate-100 dark:border-slate-800 px-3.5 py-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/60 transition-colors duration-300"
        >
          <span className="block font-label text-[10px] font-semibold uppercase tracking-[0.06em] text-[#71717A] dark:text-slate-400">
            {item.label}
          </span>
          <span
            className={`mt-0.5 block text-[13.5px] font-bold text-[#09090B] dark:text-slate-100 truncate ${
              item.mono ? 'font-mono tabular-nums' : 'font-body'
            }`}
          >
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function KpiOverviewStrip({ cards, filter, activeTheme, isDark, onSelectFilter }) {
  const gridRef = useRef(null);
  const btnRefs = useRef([]);
  const hoveredIdxRef = useRef(null);
  const rafRef = useRef(0);
  const [glowActive, setGlowActive] = useState(false);
  const activeIdx = cards.findIndex((c) => c.key === filter);
  const [lineState, setLineState] = useState({
    left: 0,
    top: 0,
    width: 0,
    visible: false,
    animate: false
  });

  const syncToIndex = (idx, animate = true) => {
    const btn = idx >= 0 ? btnRefs.current[idx] : null;
    if (!btn) {
      setLineState((prev) => ({ left: 0, top: prev.top, width: 0, visible: false, animate }));
      return;
    }
    setLineState({
      left: btn.offsetLeft,
      top: btn.offsetTop,
      width: btn.offsetWidth,
      visible: true,
      animate
    });
  };

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  useEffect(() => {
    if (hoveredIdxRef.current === null) {
      syncToIndex(activeIdx, lineState.visible);
    }
  }, [activeIdx]);

  useEffect(() => {
    const gridEl = gridRef.current;
    if (!gridEl || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      const targetIdx = hoveredIdxRef.current !== null ? hoveredIdxRef.current : activeIdx;
      syncToIndex(targetIdx, false);
    });
    ro.observe(gridEl);
    return () => ro.disconnect();
  }, [activeIdx]);

  const activatePlate = (idx) => {
    if (hoveredIdxRef.current === idx) return;
    const btn = btnRefs.current[idx];
    if (!btn) return;
    const wasVisible = hoveredIdxRef.current !== null || activeIdx >= 0;
    hoveredIdxRef.current = idx;
    const target = { left: btn.offsetLeft, top: btn.offsetTop, width: btn.offsetWidth };
    cancelAnimationFrame(rafRef.current);

    if (wasVisible) {
      setLineState({ ...target, visible: true, animate: true });
      return;
    }

    setLineState({ left: 0, top: target.top, width: 0, visible: false, animate: false });
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = requestAnimationFrame(() => {
        setLineState({ ...target, visible: true, animate: true });
      });
    });
  };

  return (
    <section
      aria-label="Queue Overview"
      onMouseEnter={() => setGlowActive(true)}
      onMouseMove={(e) => {
        btnRefs.current.forEach((btn) => {
          if (!btn) return;
          const rect = btn.getBoundingClientRect();
          btn.style.setProperty('--gx', `${e.clientX - rect.left}px`);
          btn.style.setProperty('--gy', `${e.clientY - rect.top}px`);
        });
      }}
      onMouseLeave={() => {
        cancelAnimationFrame(rafRef.current);
        hoveredIdxRef.current = null;
        setGlowActive(false);
        syncToIndex(activeIdx, true);
      }}
      className="relative shrink-0 w-full rounded-[10px] p-[1.5px] bg-transparent"
    >
      <div
        ref={gridRef}
        className="relative z-10 bg-white dark:bg-[#111827] rounded-[8.5px] overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EAE8E1] dark:divide-slate-800 border border-transparent dark:border-slate-800 transition-colors duration-300"
      >
        {/* Smooth sliding top-edge highlight line across statistic plates */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute z-20 h-[2.5px]"
          style={{
            left: `${lineState.left}px`,
            top: `${lineState.top}px`,
            width: `${lineState.width}px`,
            backgroundColor: isDark && activeTheme.dot === '#18181B' ? '#60A5FA' : activeTheme.dot,
            opacity: lineState.visible ? 1 : 0,
            transition: lineState.animate
              ? 'left 360ms cubic-bezier(0.22, 1, 0.36, 1), top 360ms cubic-bezier(0.22, 1, 0.36, 1), width 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out'
              : 'none'
          }}
        />
        {cards.map((card, idx) => {
          const isActive = filter === card.key;
          return (
            <button
              key={card.key}
              ref={(el) => { btnRefs.current[idx] = el; }}
              type="button"
              onMouseEnter={() => activatePlate(idx)}
              onMouseMove={() => activatePlate(idx)}
              onClick={() => {
                onSelectFilter(card.key);
                document.getElementById('queue-management-section')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }}
              aria-pressed={isActive}
              className={`group relative text-left px-4 py-2.5 cursor-pointer transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none ${
                isActive
                  ? (isDark ? 'bg-[#1E293B]' : activeTheme.activeTab)
                  : 'bg-white dark:bg-[#111827] hover:bg-black/[0.025] dark:hover:bg-white/[0.04]'
              }`}
            >
              {/* Shared pointer-light surface glow across joined cells */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out"
                style={{
                  opacity: glowActive ? 1 : 0,
                  background: `radial-gradient(220px circle at var(--gx, -999px) var(--gy, -999px), ${activeTheme.spot}, transparent 70%)`
                }}
              />
              <span className="relative z-10 block font-body text-[11px] font-medium text-[#71717A] dark:text-slate-400 group-hover:text-[#3F3F46] dark:group-hover:text-slate-200 transition-colors duration-300">
                {card.label}
              </span>
              <span className="relative z-10 mt-0.5 block font-headline text-[19px] font-bold text-[#09090B] dark:text-slate-100 tabular-nums leading-tight transition-colors duration-300">
                <AnimatedNumber value={card.count} />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function AdminProfileMenu({ admin, onOpenEditProfile, onOpenSettings, onRequestLogout }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open admin profile menu"
        onClick={() => setOpen((v) => !v)}
        className={`relative inline-flex items-center justify-center rounded-full p-0.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 ${
          open
            ? 'ring-2 ring-[#2563EB]/50 shadow-[0_6px_16px_rgba(37,99,235,0.2)]'
            : 'shadow-[0_2px_10px_rgba(15,23,42,0.14)] hover:scale-105 hover:shadow-[0_4px_14px_rgba(15,23,42,0.18)] active:scale-95'
        }`}
      >
        <AdminAvatar admin={admin} sizeClass="w-10 h-10 text-[13px]" />
      </button>

      <div
        role="menu"
        aria-hidden={!open}
        className={`origin-top-right absolute right-0 top-full mt-2 z-50 w-[264px] sm:w-[280px] rounded-[14px] bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-700/90 shadow-[0_18px_40px_-10px_rgba(15,23,42,0.16),0_6px_16px_-4px_rgba(15,23,42,0.08)] dark:shadow-[0_20px_48px_-10px_rgba(0,0,0,0.65)] overflow-hidden transition-[opacity,transform] ${
          open
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto duration-300 ease-out'
            : 'opacity-0 scale-95 -translate-y-1.5 pointer-events-none duration-[220ms] ease-in'
        }`}
      >
        <div className="px-4 py-3.5 bg-[#FAFBFC] dark:bg-[#0F172A] border-b border-slate-100 dark:border-slate-800 flex items-center gap-3 transition-colors duration-300">
          <AdminAvatar admin={admin} sizeClass="w-10 h-10 text-[13px]" />
          <div className="min-w-0 flex-1">
            <p className="font-title text-[13.5px] font-bold text-[#09090B] dark:text-slate-100 truncate">{admin.name}</p>
            <p className="font-body text-[12px] text-[#64748B] dark:text-slate-400 truncate">{admin.email}</p>
          </div>
        </div>

        <div className="p-1.5 flex flex-col gap-0.5">
          <button
            type="button"
            role="menuitem"
            tabIndex={open ? 0 : -1}
            onClick={() => {
              setOpen(false);
              onOpenEditProfile();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[9px] text-left font-body text-[13px] font-medium text-[#18181B] dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors duration-150"
          >
            <span className="material-symbols-outlined text-[18px] text-[#64748B] dark:text-slate-400" aria-hidden="true">edit</span>
            <span>Edit Profile</span>
          </button>

          <button
            type="button"
            role="menuitem"
            tabIndex={open ? 0 : -1}
            onClick={() => {
              setOpen(false);
              onOpenSettings();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[9px] text-left font-body text-[13px] font-medium text-[#18181B] dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors duration-150"
          >
            <span className="material-symbols-outlined text-[18px] text-[#64748B] dark:text-slate-400" aria-hidden="true">settings</span>
            <span>Settings</span>
          </button>
        </div>

        <div className="p-1.5 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            role="menuitem"
            tabIndex={open ? 0 : -1}
            onClick={() => {
              setOpen(false);
              onRequestLogout();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[9px] text-left font-body text-[13px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors duration-150"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function TokenRowActionsMenu({ token, onPreview, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    if (!open && wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      const scrollParent = wrapRef.current.closest('.overflow-y-auto');
      const bottomLimit = scrollParent ? scrollParent.getBoundingClientRect().bottom : window.innerHeight;
      setOpenUp(rect.bottom + 132 > bottomLimit);
    }
    setOpen((v) => !v);
  };

  return (
    <div ref={wrapRef} className={`relative inline-flex justify-end ${open ? 'z-40' : ''}`}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${token.id}`}
        onClick={handleToggle}
        className={`w-8 h-8 rounded-[8px] inline-flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 ${
          open
            ? 'bg-slate-200/80 dark:bg-slate-700 text-[#0F172A] dark:text-white'
            : 'text-[#52525B] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#0F172A] dark:hover:text-white'
        }`}
      >
        <span className="material-symbols-outlined text-[19px]" aria-hidden="true">more_vert</span>
      </button>

      <div
        role="menu"
        aria-hidden={!open}
        className={`absolute right-0 w-[136px] rounded-[11px] bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-700/90 shadow-[0_14px_32px_-8px_rgba(15,23,42,0.18),0_4px_12px_-2px_rgba(15,23,42,0.08)] dark:shadow-[0_16px_36px_-8px_rgba(0,0,0,0.65)] p-1 flex flex-col gap-0.5 transition-[opacity,transform] ${
          openUp ? 'bottom-full mb-1 origin-bottom-right' : 'top-full mt-1 origin-top-right'
        } ${
          open
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto duration-300 ease-out'
            : `opacity-0 scale-95 pointer-events-none duration-[220ms] ease-in ${openUp ? 'translate-y-1.5' : '-translate-y-1.5'}`
        }`}
      >
        <button
          type="button"
          role="menuitem"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            setOpen(false);
            onPreview(token);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] text-left font-body text-[12.5px] font-medium text-[#18181B] dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors duration-150"
        >
          <span className="material-symbols-outlined text-[16px] text-[#2563EB] dark:text-blue-400" aria-hidden="true">visibility</span>
          <span>Preview</span>
        </button>

        <button
          type="button"
          role="menuitem"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            setOpen(false);
            onEdit(token);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] text-left font-body text-[12.5px] font-medium text-[#18181B] dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors duration-150"
        >
          <span className="material-symbols-outlined text-[16px] text-[#64748B] dark:text-slate-400" aria-hidden="true">edit</span>
          <span>Edit</span>
        </button>

        <button
          type="button"
          role="menuitem"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            setOpen(false);
            onDelete(token);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] text-left font-body text-[12.5px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors duration-150"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
          <span>Delete</span>
        </button>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [state, setState] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  // Modals
  const [pauseOpen, setPauseOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState('Lunch Break');
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueForm, setIssueForm] = useState({
    name: '',
    enrollment: '',
    mobile: '',
    dept: 'Computer Application',
    year: 'First Year',
    purpose: 'Semester Tuition Fee'
  });
  const [previewTok, setPreviewTok] = useState(null);
  const [editTok, setEditTok] = useState(null);
  const [deleteTok, setDeleteTok] = useState(null);
  const lastPreviewTokRef = useRef(null);
  const lastEditTokRef = useRef(null);
  const lastDeleteTokRef = useRef(null);
  if (previewTok) lastPreviewTokRef.current = previewTok;
  if (editTok) lastEditTokRef.current = editTok;
  if (deleteTok) lastDeleteTokRef.current = deleteTok;
  const displayPreviewTok = previewTok || lastPreviewTokRef.current;
  const displayEditTok = editTok || lastEditTokRef.current;
  const displayDeleteTok = deleteTok || lastDeleteTokRef.current;
  const [historyOpen, setHistoryOpen] = useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const [pdfDownloading, setPdfDownloading] = useState(false);
  const [shakeTarget, setShakeTarget] = useState(null);
  const [counterNoteVisible, setCounterNoteVisible] = useState(false);
  const shakeTimerRef = useRef(null);
  const noteTimerRef = useRef(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('queue');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [serverOffset, setServerOffset] = useState(0);
  const [themeId, setThemeId] = useState(() => getSavedAdminTheme());
  const [colorMode, setColorMode] = useState(() => getSavedColorMode());
  const searchInputRef = useRef(null);
  const activeTheme = DASHBOARD_THEMES[themeId] || DASHBOARD_THEMES.graphite;
  const isDark = colorMode === 'dark';

  useEffect(() => {
    setSavedColorMode(colorMode);
  }, [colorMode]);

  const toggleColorMode = () => {
    setColorMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    if (noteTimerRef.current) clearTimeout(noteTimerRef.current);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (pauseOpen || issueOpen || previewTok || editTok || deleteTok || historyOpen || closeConfirmOpen || resetConfirmOpen || profileEditOpen || settingsOpen || logoutConfirmOpen) return;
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
  }, [pauseOpen, issueOpen, previewTok, editTok, deleteTok, historyOpen, closeConfirmOpen, resetConfirmOpen, profileEditOpen, settingsOpen, logoutConfirmOpen, state?.counter?.status]);

  const [socketConnected, setSocketConnected] = useState(false);

  const loadState = async () => {
    if (!getAdminToken()) {
      navigate('/admin/login', { replace: true });
      return;
    }
    try {
      const data = await api.getState({ scope: 'admin', historyLimit: 100 });
      if (!data?.admin) {
        clearAdminToken();
        navigate('/admin/login', { replace: true });
        return;
      }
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
    let bc;
    try {
      bc = new BroadcastChannel('smartcampus_queue_v1');
      bc.onmessage = () => loadState();
    } catch {
      // ignore
    }
    const unsubSocket = subscribeQueueRealtime({
      admin: true,
      onUpdate: () => loadState(),
      onConnectionChange: (connected) => setSocketConnected(connected)
    });
    return () => {
      if (bc) bc.close();
      unsubSocket();
    };
  }, []);

  useEffect(() => {
    const intervalMs = socketConnected ? 15000 : 5000;
    const timer = setInterval(loadState, intervalMs);
    return () => clearInterval(timer);
  }, [socketConnected]);

  const counter = state?.counter || {
    number: '01',
    name: 'Main Counter',
    department: '',
    location: 'Main Building',
    hours: 'Not Configured',
    status: 'closed',
    pauseReason: ''
  };
  const admin = state?.admin
    ? { ...state.admin, avatar: state.admin.avatar || '' }
    : { name: 'Administrator', email: '', avatar: '', role: 'none', permissions: [] };
  const can = (perm) => Array.isArray(admin?.permissions) && admin.permissions.includes(perm);
  const tokens = state?.tokens || [];
  const deletedHistory = state?.deletedHistory || [];

  const totalCount = tokens.length;
  const completedCount = tokens.filter((t) => t.status === 'completed').length;
  const inProgressCount = tokens.filter((t) => t.status === 'serving').length;
  const remainingCount = tokens.filter((t) => t.status === 'waiting').length;

  const isAutoMode = counter.autoAdvance !== false;
  const serving = tokens.find((t) => t.status === 'serving');
  const perTokenSec = Math.max(0, Number(counter?.avgServiceSeconds || 0));
  const previewDelaySec = Math.max(0, Number(counter?.previewDelaySteps || 0)) * perTokenSec;
  const serverNow = nowMs + serverOffset;
  const servingElapsedMs =
    counter?.status === 'active' && isAutoMode
      ? Number(counter?.pausedElapsedMs || 0) + Math.max(0, serverNow - Number(counter?.servingStartedAt || serverNow))
      : Number(counter?.pausedElapsedMs || 0);
  const servingRemainingSec = serving
    ? isAutoMode
      ? Math.max(0, perTokenSec + previewDelaySec - Math.floor(servingElapsedMs / 1000))
      : perTokenSec + previewDelaySec
    : 0;

  useEffect(() => {
    if (!previewTok && (!serving || counter.status !== 'active' || !isAutoMode)) return undefined;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [Boolean(previewTok), Boolean(serving), counter.status, isAutoMode]);

  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    return tokens.filter((t) => {
      const matchF = filter === 'all' || t.status === filter;
      const matchQ =
        !q ||
        t.id.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        (t.enrollment || '').toLowerCase().includes(q);
      return matchF && matchQ;
    }).reverse();
  }, [tokens, filter, q]);

  const filteredDeletedHistory = useMemo(() => {
    return deletedHistory.filter((h) => {
      if (!q) return true;
      return (
        (h.id || '').toLowerCase().includes(q) ||
        (h.name || '').toLowerCase().includes(q) ||
        (h.enrollment || '').toLowerCase().includes(q) ||
        (h.reason || '').toLowerCase().includes(q)
      );
    });
  }, [deletedHistory, q]);

  const handleOpenCounter = async () => {
    if (counter.autoStart) return;
    const prevState = state;
    setState((prev) => (prev ? { ...prev, counter: { ...prev.counter, status: 'active', pauseReason: '', adminClosed: false } } : prev));
    try {
      const updated = await api.updateCounter({ status: 'active', pauseReason: '' });
      setState((prev) => (prev ? { ...prev, counter: { ...prev.counter, ...updated } } : prev));
      loadState();
    } catch (err) {
      setState(prevState);
      showToast('error', err?.message || 'Unable to open counter.');
    }
  };

  const handleCloseCounter = async () => {
    setCloseConfirmOpen(false);
    if (counter.autoStart) return;
    const prevState = state;
    setState((prev) => (prev ? { ...prev, counter: { ...prev.counter, status: 'closed', adminClosed: true } } : prev));
    try {
      const updated = await api.updateCounter({ status: 'closed' });
      setState((prev) => (prev ? { ...prev, counter: { ...prev.counter, ...updated } } : prev));
    } catch (err) {
      setState(prevState);
      showToast('error', err?.message || 'Unable to close counter.');
    }
  };

  const handlePauseToggle = async () => {
    if (counter.status === 'paused') {
      const prevState = state;
      setState((prev) => (prev ? { ...prev, counter: { ...prev.counter, status: 'active', pauseReason: '' } } : prev));
      try {
        const updated = await api.updateCounter({ status: 'active', pauseReason: '' });
        setState((prev) => (prev ? { ...prev, counter: { ...prev.counter, ...updated } } : prev));
      } catch (err) {
        setState(prevState);
        showToast('error', err?.message || 'Unable to resume counter.');
      }
    } else {
      setPauseOpen(true);
    }
  };

  const handleConfirmPause = async () => {
    const prevState = state;
    setPauseOpen(false);
    setState((prev) => (prev ? { ...prev, counter: { ...prev.counter, status: 'paused', pauseReason } } : prev));
    try {
      const updated = await api.updateCounter({ status: 'paused', pauseReason });
      setState((prev) => (prev ? { ...prev, counter: { ...prev.counter, ...updated } } : prev));
    } catch (err) {
      setState(prevState);
      showToast('error', err?.message || 'Unable to pause counter.');
    }
  };

  const isCounterUnavailable = counter.status === 'paused' || counter.status === 'closed';

  useEffect(() => {
    if (!isCounterUnavailable) {
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (noteTimerRef.current) clearTimeout(noteTimerRef.current);
      setShakeTarget(null);
      setCounterNoteVisible(false);
    }
  }, [isCounterUnavailable]);

  const triggerCounterUnavailableNotice = (target) => {
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    if (noteTimerRef.current) clearTimeout(noteTimerRef.current);
    setShakeTarget(null);
    requestAnimationFrame(() => {
      setShakeTarget(target);
    });
    shakeTimerRef.current = setTimeout(() => setShakeTarget(null), 400);
    setCounterNoteVisible(true);
    noteTimerRef.current = setTimeout(() => setCounterNoteVisible(false), 3200);
  };

  const handleCallNext = async () => {
    if (isCounterUnavailable) {
      triggerCounterUnavailableNotice('next');
      return;
    }
    const prevState = state;
    if (prevState?.tokens) {
      const nowEpoch = Date.now();
      let completedCurrent = false;
      let promotedNext = false;
      const optimisticTokens = prevState.tokens.map((t) => {
        if (!completedCurrent && t.status === 'serving') {
          completedCurrent = true;
          return { ...t, status: 'completed' };
        }
        if (!promotedNext && t.status === 'waiting') {
          promotedNext = true;
          return { ...t, status: 'serving', servingStartedAt: new Date(nowEpoch).toISOString() };
        }
        return t;
      });
      setState({
        ...prevState,
        tokens: optimisticTokens,
        counter: { ...prevState.counter, servingStartedAt: nowEpoch + serverOffset, pausedElapsedMs: 0 }
      });
    }
    try {
      setState(await api.callNext());
    } catch (err) {
      setState(prevState);
      showToast('error', err?.message || 'Unable to call next token.');
    }
  };

  const handlePrevToken = async () => {
    if (isCounterUnavailable) {
      triggerCounterUnavailableNotice('prev');
      return;
    }
    const prevState = state;
    if (prevState?.tokens) {
      const completedIdx = [...prevState.tokens].reverse().findIndex((t) => t.status === 'completed');
      if (completedIdx !== -1) {
        const targetIdx = prevState.tokens.length - 1 - completedIdx;
        const optimisticTokens = prevState.tokens.map((t, i) => {
          if (t.status === 'serving') return { ...t, status: 'waiting' };
          if (i === targetIdx) return { ...t, status: 'serving' };
          return t;
        });
        setState({ ...prevState, tokens: optimisticTokens });
      }
    }
    try {
      setState(await api.prevToken());
    } catch (err) {
      setState(prevState);
      showToast('error', err?.message || 'Unable to restore previous token.');
    }
  };

  const handleResetQueue = async () => {
    setResetConfirmOpen(false);
    const prevState = state;
    setState((prev) => (prev ? { ...prev, tokens: [] } : prev));
    try {
      setState(await api.resetQueue());
    } catch (err) {
      setState(prevState);
      showToast('error', err?.message || 'Unable to reset queue.');
    }
  };

  const handleToggleAutoAdvance = async () => {
    const prevState = state;
    const nextAuto = !isAutoMode;
    setState((prev) => (prev ? { ...prev, counter: { ...prev.counter, autoAdvance: nextAuto } } : prev));
    try {
      const updated = await api.updateCounter({ autoAdvance: nextAuto });
      setState((prev) => (prev ? { ...prev, counter: { ...prev.counter, ...updated } } : prev));
    } catch (err) {
      setState(prevState);
      showToast('error', err?.message || 'Unable to update Auto Calling.');
    }
  };

  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    const prevState = state;
    const payload = {
      name: issueForm.name.trim(),
      enrollment: issueForm.enrollment.trim().toUpperCase(),
      mobile: issueForm.mobile.trim(),
      dept: issueForm.dept,
      year: issueForm.year,
      purpose: issueForm.purpose
    };
    const tempId = `PENDING-${Date.now()}`;
    setIssueOpen(false);
    setIssueForm({
      name: '',
      enrollment: '',
      mobile: '',
      dept: 'Computer Application',
      year: 'First Year',
      purpose: 'Semester Tuition Fee'
    });
    setState((prev) =>
      prev
        ? {
            ...prev,
            tokens: [
              ...(prev.tokens || []),
              {
                ...payload,
                id: tempId,
                status: 'waiting',
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              }
            ]
          }
        : prev
    );
    try {
      const created = await api.createToken(payload);
      setState((prev) =>
        prev
          ? {
              ...prev,
              tokens: (prev.tokens || []).map((t) => (t.id === tempId ? created : t))
            }
          : prev
      );
      await loadState();
    } catch (err) {
      setState(prevState);
      showToast('error', err?.message || 'Unable to issue token.');
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editTok) return;
    const prevState = state;
    const targetId = editTok.id;
    const patch = {
      name: editTok.name.trim(),
      enrollment: editTok.enrollment.trim().toUpperCase(),
      mobile: editTok.mobile.trim(),
      dept: editTok.dept,
      year: editTok.year,
      purpose: editTok.purpose,
      status: editTok.status
    };
    setEditTok(null);
    setState((prev) =>
      prev
        ? {
            ...prev,
            tokens: (prev.tokens || []).map((t) => (t.id === targetId ? { ...t, ...patch } : t))
          }
        : prev
    );
    try {
      const updated = await api.updateToken(targetId, patch);
      setState((prev) =>
        prev
          ? {
              ...prev,
              tokens: (prev.tokens || []).map((t) => (t.id === targetId ? { ...t, ...updated } : t))
            }
          : prev
      );
    } catch (err) {
      setState(prevState);
      showToast('error', err?.message || 'Unable to update token.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTok) return;
    const prevState = state;
    const targetId = deleteTok.id;
    setDeleteTok(null);
    setState((prev) =>
      prev
        ? {
            ...prev,
            tokens: (prev.tokens || []).filter((t) => t.id !== targetId)
          }
        : prev
    );
    try {
      await api.deleteToken(targetId);
      await loadState();
    } catch (err) {
      setState(prevState);
      showToast('error', err?.message || 'Unable to delete token.');
    }
  };

  const [loadingMore, setLoadingMore] = useState(false);

  const handleLoadMoreTokens = async () => {
    const nextCursor = state?.tokensPageInfo?.nextCursor;
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await api.getTokens({ cursor: nextCursor, limit: 50 });
      const older = Array.isArray(res?.items) ? [...res.items].reverse() : [];
      setState((prev) => {
        if (!prev) return prev;
        const existingIds = new Set((prev.tokens || []).map((t) => t.id));
        const merged = [...older.filter((t) => !existingIds.has(t.id)), ...(prev.tokens || [])];
        return { ...prev, tokens: merged, tokensPageInfo: res.pageInfo };
      });
    } catch (err) {
      showToast('error', err?.message || 'Unable to load older tokens.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleLoadMoreHistory = async () => {
    const nextCursor = state?.historyPageInfo?.nextCursor;
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await api.getDeletedHistory({ cursor: nextCursor, limit: 50 });
      const older = Array.isArray(res?.items) ? res.items : [];
      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          deletedHistory: [...(prev.deletedHistory || []), ...older],
          historyPageInfo: res.pageInfo
        };
      });
    } catch (err) {
      showToast('error', err?.message || 'Unable to load more deleted history.');
    } finally {
      setLoadingMore(false);
    }
  };

  const showToast = (type, message) => {
    setToast({ type, message });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  };

  const handleDownloadDeletedPdf = async () => {
    if (pdfDownloading) return;
    setPdfDownloading(true);
    try {
      const [report, { downloadDeletedHistoryPdf }] = await Promise.all([
        api.getDeletedHistory(),
        import('../utils/deletedHistoryPdf.js')
      ]);
      const fileName = downloadDeletedHistoryPdf(report);
      showToast('success', `Downloaded ${fileName}`);
    } catch (err) {
      showToast('error', err.message || 'Failed to generate Deleted History PDF.');
    } finally {
      setPdfDownloading(false);
    }
  };

  return (
    <div className={`min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row transition-colors duration-300 ${isDark ? 'bg-[#0B1120] text-slate-100' : activeTheme.canvas}`}>
      {/* Expandable Floating Left Sidebar (Faivra-style collapsed icon rail -> full width on hover) */}
      <aside className="no-print group/sidebar w-full lg:relative lg:my-3 lg:ml-3 lg:z-30 lg:w-[68px] lg:hover:w-[252px] shrink-0 bg-[#F8FAFC]/95 dark:bg-[#0F172A]/95 border border-slate-200/90 dark:border-slate-800 text-slate-800 dark:text-slate-100 shadow-[0_8px_28px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl lg:rounded-[20px] flex flex-col justify-between p-2.5 lg:py-3.5 lg:px-2.5 overflow-hidden transition-[width,background-color,border-color,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
        <div className="flex flex-col gap-3 min-h-0">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800 px-[3px]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[10px] bg-[#0F172A] dark:bg-[#2563EB] text-white flex items-center justify-center shrink-0 transition-colors duration-300">
                <span className="material-symbols-outlined text-[20px]">school</span>
              </div>
              <div className="lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200 whitespace-nowrap overflow-hidden">
                <p className="font-title text-[15.5px] font-bold tracking-tight leading-tight text-slate-900 dark:text-white">SmartCampus</p>
                <p className="font-body text-[11px] text-slate-500 dark:text-slate-400">Admin Console</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Toggle sidebar menu"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden w-9 h-9 rounded-[10px] bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center text-slate-800 dark:text-slate-100"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>
          </div>

          <nav aria-label="Admin Navigation" className={`${sidebarOpen ? 'flex' : 'hidden'} lg:flex flex-col gap-1.5 flex-1 min-h-0 overflow-y-auto overflow-x-hidden`}>
            <Link
              to="/admin/dashboard"
              title="Counter Console"
              aria-label="Counter Console"
              className="h-10 w-full flex items-center gap-3 px-[13px] rounded-[10px] bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/30 text-[#1D4ED8] dark:text-blue-300 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
            >
              <span className="w-5 flex items-center justify-center shrink-0" aria-hidden="true">
                <span className="material-symbols-outlined text-[19px]" style={{ fontVariationSettings: "'FILL' 1" }}>dashboard</span>
              </span>
              <span className="font-body text-[13px] font-semibold whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                Counter Console
              </span>
            </Link>

            <button
              type="button"
              title="Issue New Token"
              aria-label="Issue New Token"
              onClick={() => {
                setIssueOpen(true);
                setSidebarOpen(false);
              }}
              className="h-10 w-full flex items-center gap-3 px-[13px] rounded-[10px] border border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
            >
              <span className="w-5 flex items-center justify-center shrink-0" aria-hidden="true">
                <span className="material-symbols-outlined text-[19px] text-[#2563EB] dark:text-blue-400">add_circle</span>
              </span>
              <span className="font-body text-[13px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                Issue New Token
              </span>
            </button>

            <button
              type="button"
              title="Deleted History"
              aria-label="Deleted History"
              onClick={() => {
                setFilter(filter === 'deleted_history' ? 'all' : 'deleted_history');
                setSidebarOpen(false);
                document.getElementById('queue-management-section')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }}
              aria-pressed={filter === 'deleted_history'}
              className={`h-10 w-full flex items-center gap-3 px-[13px] rounded-[10px] text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 ${
                filter === 'deleted_history'
                  ? 'bg-rose-50 dark:bg-rose-500/15 border border-rose-200/80 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
                  : 'border border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="w-5 flex items-center justify-center shrink-0" aria-hidden="true">
                <span className="material-symbols-outlined text-[19px] text-rose-600 dark:text-rose-400">delete_history</span>
              </span>
              <span className="font-body text-[13px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                Deleted History
              </span>
            </button>

            <button
              type="button"
              title={counter.status === 'paused' ? 'Resume Session' : 'Pause Session'}
              aria-label={counter.status === 'paused' ? 'Resume Session' : 'Pause Session'}
              onClick={() => {
                handlePauseToggle();
                setSidebarOpen(false);
              }}
              className={`h-10 w-full flex items-center gap-3 px-[13px] rounded-[10px] text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 ${
                counter.status === 'paused'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/20 focus-visible:ring-emerald-500/40'
                  : 'border border-transparent text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/15 focus-visible:ring-amber-500/40'
              }`}
            >
              <span className="w-5 flex items-center justify-center shrink-0" aria-hidden="true">
                <span
                  className={`material-symbols-outlined text-[19px] ${
                    counter.status === 'paused' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {counter.status === 'paused' ? 'play_circle' : 'pause_circle'}
                </span>
              </span>
              <span className="font-body text-[13px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                {counter.status === 'paused' ? 'Resume Session' : 'Pause Session'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={isAutoMode}
              aria-label={isAutoMode ? 'Auto Calling: ON' : 'Auto Calling: OFF'}
              title={isAutoMode ? 'Auto Calling: ON' : 'Auto Calling: OFF'}
              onClick={handleToggleAutoAdvance}
              className="h-10 w-full flex items-center justify-between gap-2 px-[13px] rounded-[10px] border border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-5 flex items-center justify-center shrink-0" aria-hidden="true">
                  <span
                    className={`material-symbols-outlined text-[19px] transition-colors ${
                      isAutoMode ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {isAutoMode ? 'autorenew' : 'touch_app'}
                  </span>
                </span>
                <span className="font-body text-[13px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                  Auto Calling
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`w-8 h-[18px] rounded-full p-0.5 shrink-0 transition-all duration-200 lg:opacity-0 lg:group-hover/sidebar:opacity-100 ${
                  isAutoMode ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                }`}
              >
                <span
                  className={`block w-3.5 h-3.5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    isAutoMode ? 'translate-x-3.5' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              data-control="counter-control"
              disabled={Boolean(counter.autoStart)}
              aria-disabled={Boolean(counter.autoStart)}
              aria-checked={counter.status !== 'closed'}
              aria-label={
                counter.autoStart
                  ? 'Counter controlled automatically by schedule'
                  : counter.status === 'closed'
                    ? 'Counter: CLOSED'
                    : 'Counter: OPEN'
              }
              title={
                counter.autoStart
                  ? 'Controlled automatically by schedule (Auto Start ON)'
                  : counter.status === 'closed'
                    ? 'Counter: CLOSED'
                    : 'Counter: OPEN'
              }
              onClick={() => {
                if (counter.autoStart) return;
                if (counter.status === 'closed') {
                  handleOpenCounter();
                } else {
                  setCloseConfirmOpen(true);
                }
                setSidebarOpen(false);
              }}
              className={`h-10 w-full flex items-center justify-between gap-2 px-[13px] rounded-[10px] border border-transparent text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 ${
                counter.autoStart
                  ? 'opacity-50 cursor-not-allowed text-slate-500 dark:text-slate-400'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-5 flex items-center justify-center shrink-0" aria-hidden="true">
                  <span
                    className={`material-symbols-outlined text-[19px] transition-colors ${
                      counter.status === 'closed' ? 'text-rose-500 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {counter.status === 'closed' ? 'lock' : 'lock_open'}
                  </span>
                </span>
                <span className="font-body text-[13px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                  Counter
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`w-8 h-[18px] rounded-full p-0.5 shrink-0 transition-all duration-200 lg:opacity-0 lg:group-hover/sidebar:opacity-100 ${
                  counter.status === 'closed' ? 'bg-rose-400/80 dark:bg-rose-500/70' : 'bg-emerald-500'
                }`}
              >
                <span
                  className={`block w-3.5 h-3.5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    counter.status === 'closed' ? 'translate-x-0' : 'translate-x-3.5'
                  }`}
                />
              </span>
            </button>
          </nav>
        </div>

        <div className={`${sidebarOpen ? 'flex' : 'hidden'} lg:flex flex-col gap-1.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-800`}>
          <button
            type="button"
            title="QR Generator"
            aria-label="QR Generator"
            aria-current={activeSection === 'qr' ? 'page' : undefined}
            onClick={() => {
              setActiveSection((prev) => (prev === 'qr' ? 'queue' : 'qr'));
              setSidebarOpen(false);
            }}
            className={`h-10 w-full flex items-center gap-3 px-[13px] rounded-[10px] border text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 ${
              activeSection === 'qr'
                ? 'bg-blue-50/90 dark:bg-blue-500/15 border-blue-200/80 dark:border-blue-500/30 text-[#1D4ED8] dark:text-blue-300'
                : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span className="w-5 flex items-center justify-center shrink-0" aria-hidden="true">
              <span className="material-symbols-outlined text-[19px] text-[#2563EB] dark:text-blue-400">qr_code_2</span>
            </span>
            <span className="font-body text-[13px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
              QR Generator
            </span>
          </button>

          <button
            type="button"
            title="Reset Queue"
            aria-label="Reset Queue"
            onClick={() => {
              setResetConfirmOpen(true);
              setSidebarOpen(false);
            }}
            className="h-10 w-full flex items-center gap-3 px-[13px] rounded-[10px] border border-transparent text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
          >
            <span className="w-5 flex items-center justify-center shrink-0" aria-hidden="true">
              <span className="material-symbols-outlined text-[19px]">restart_alt</span>
            </span>
            <span className="font-body text-[13px] font-semibold whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
              Reset Queue
            </span>
          </button>
        </div>
      </aside>

      {/* Main Dashboard Content */}
      <main className="flex-1 min-w-0 min-h-0 p-gutter-md lg:py-5 lg:pr-5 lg:pl-3.5 flex flex-col gap-3.5 lg:h-full lg:overflow-hidden">
        <header className="no-print shrink-0 rounded-[10px] bg-white dark:bg-[#111827] border border-[#EAE8E1]/70 dark:border-slate-800 px-4 py-2.5 transition-colors duration-300">
          <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-headline text-[18px] font-bold leading-tight text-navy dark:text-slate-100 transition-colors duration-300">
                {counter.number ? (String(counter.number).toLowerCase().startsWith('counter') ? counter.number : `Counter ${counter.number}`) : 'Counter 01'} — {counter.name || 'Main Counter'}
              </h1>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-slate-400 truncate transition-colors duration-300">
              {[
                counter.department,
                counter.location || 'Main Building',
                !counter.hours || counter.hours === 'Not Configured' ? 'Operating hours not set' : counter.hours
              ].filter(Boolean).join(' • ')}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {counter.status === 'paused' ? (
              <span role="status" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-status-orange-container text-on-status-orange-container dark:bg-amber-500/15 dark:text-amber-300">
                <span className="w-2 h-2 rounded-full bg-status-orange dark:bg-amber-400"></span>
                <span className="font-label text-label-sm">Paused ({counter.pauseReason || 'Break'})</span>
              </span>
            ) : counter.status === 'closed' ? (
              <span role="status" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-status-red-container text-on-status-red-container dark:bg-rose-500/15 dark:text-rose-300">
                <span className="w-2 h-2 rounded-full bg-status-red dark:bg-rose-400"></span>
                <span className="font-label text-label-sm">Closed Counter</span>
              </span>
            ) : (
              <span role="status" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-status-green-container text-on-status-green-container dark:bg-emerald-500/15 dark:text-emerald-300">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-status-green dark:bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-status-green dark:bg-emerald-400"></span>
                </span>
                <span className="font-label text-label-sm">Active Counter</span>
              </span>
            )}
            <button
              type="button"
              onClick={toggleColorMode}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-pressed={isDark}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex items-center justify-center p-1 bg-transparent border-0 text-[#0F172A] dark:text-slate-100 focus-visible:outline-none"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
            <AdminProfileMenu
              admin={admin}
              onOpenEditProfile={() => setProfileEditOpen(true)}
              onOpenSettings={() => setSettingsOpen(true)}
              onRequestLogout={() => setLogoutConfirmOpen(true)}
            />
          </div>
          </div>
        </header>

        {state?.admin && !can('queue:read') ? (
          <section className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md w-full rounded-[14px] bg-white dark:bg-[#111827] border border-rose-200 dark:border-rose-500/30 p-6 text-center flex flex-col items-center gap-3 shadow-sm">
              <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <span className="material-symbols-outlined text-[26px]">lock</span>
              </div>
              <h2 className="font-headline text-[18px] font-bold text-navy dark:text-slate-100">
                Access Denied
              </h2>
              <p className="font-body text-[13.5px] text-slate-600 dark:text-slate-400">
                Your account role (<code className="font-mono font-semibold">{admin.role || 'none'}</code>) defaults to no access. Ask a Counter Administrator to assign a role before managing the queue.
              </p>
            </div>
          </section>
        ) : activeSection === 'qr' ? (
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center text-slate-500 font-body text-sm">
                Loading QR Generator...
              </div>
            }
          >
            <QrGeneratorPage
              counter={counter}
              collegeName={state?.collegeName || counter.collegeName}
              onNotify={showToast}
            />
          </Suspense>
        ) : (
        <>
        {/* Overview KPI Strip (Joint compact 4-cell bar with sliding border highlight) */}
        <KpiOverviewStrip
          cards={[
            { key: 'all', label: 'Total Tokens', count: totalCount },
            { key: 'completed', label: 'Completed Tokens', count: completedCount },
            { key: 'serving', label: 'In Progress', count: inProgressCount },
            { key: 'waiting', label: 'Waiting', count: remainingCount }
          ]}
          filter={filter}
          activeTheme={activeTheme}
          isDark={isDark}
          onSelectFilter={setFilter}
        />

        {/* Main 2-Column Workspace: Live Counter Status (Left) + Queue Management (Right) — Equal Size */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-stretch">
          {/* Live Counter Status */}
          <section
            className="h-full min-h-0 rounded-[10px] bg-white dark:bg-[#111827] border border-[#EAE8E1]/70 dark:border-slate-800 p-5 flex flex-col gap-3.5 transition-colors duration-300"
            style={{
              backgroundImage: isDark
                ? 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)'
                : 'radial-gradient(rgba(24, 24, 27, 0.075) 1px, transparent 1px)',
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
                <h2 className="font-title text-title-md text-navy dark:text-slate-100 transition-colors duration-300">Live Counter Status</h2>
              </div>
              {serving && isAutoMode && perTokenSec > 0 && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-xs tabular-nums transition-colors duration-300 ${
                    counter.status === 'active'
                      ? 'bg-blue-50 text-[#1769E8] border border-blue-200/70 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'
                      : 'bg-orange-50 text-[#EA580C] border border-orange-200/70 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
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

            <div className="flex flex-col gap-2 shrink-0">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-disabled={isCounterUnavailable}
                  onClick={handlePrevToken}
                  className={`group/btn w-full inline-flex items-center justify-center gap-2.5 min-h-[44px] px-4 rounded-[11px] bg-white dark:bg-slate-800/85 border border-slate-200/90 dark:border-slate-700/90 text-[#0F172A] dark:text-slate-100 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/35 ${
                    isCounterUnavailable
                      ? 'opacity-50 cursor-not-allowed'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 hover:shadow-[0_3px_10px_rgba(15,23,42,0.08)] active:scale-[0.98]'
                  } ${shakeTarget === 'prev' ? 'animate-subtle-shake' : ''}`}
                >
                  <span
                    className={`w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center transition-all duration-200 ${
                      isCounterUnavailable ? '' : 'group-hover/btn:-translate-x-0.5 group-hover/btn:bg-slate-200/80 dark:group-hover/btn:bg-slate-700 group-hover/btn:text-[#0F172A] dark:group-hover/btn:text-white'
                    }`}
                    aria-hidden="true"
                  >
                    <span className="material-symbols-outlined text-[15px]">arrow_back</span>
                  </span>
                  <span className="font-title text-[13.5px] font-semibold tracking-[-0.01em]">Previous Token</span>
                </button>
                <button
                  type="button"
                  aria-disabled={isCounterUnavailable}
                  onClick={handleCallNext}
                  className={`group/btn w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-[8px] bg-status-green text-on-status-green shadow-sm transition-all duration-150 ${
                    isCounterUnavailable
                      ? 'opacity-50 cursor-not-allowed'
                      : 'hover:opacity-95 active:scale-[0.97]'
                  } ${shakeTarget === 'next' ? 'animate-subtle-shake' : ''}`}
                >
                  <span className="font-label text-label-lg">Call Next</span>
                  <span
                    className={`material-symbols-outlined text-[18px] transition-transform duration-150 ${
                      isCounterUnavailable ? '' : 'group-hover/btn:translate-x-1'
                    }`}
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </button>
              </div>

              <div
                role="status"
                aria-live="polite"
                aria-hidden={!counterNoteVisible}
                className={`overflow-hidden transition-all duration-300 ease-out ${
                  counterNoteVisible && isCounterUnavailable
                    ? 'max-h-12 opacity-100 translate-y-0'
                    : 'max-h-0 opacity-0 -translate-y-1 pointer-events-none'
                }`}
              >
                <p className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 font-body text-[12px] font-medium text-amber-800 dark:text-amber-300 text-center">
                  <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">info</span>
                  <span>Please open the counter first to use Next and Preview.</span>
                </p>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-2.5 overflow-y-auto">
              {(() => {
                const radius = 44;
                const circumference = 2 * Math.PI * radius;
                const progress = serving ? Math.max(0, Math.min(1, servingRemainingSec / perTokenSec)) : 0;
                const dashOffset = circumference * (1 - progress);
                const ringColor = !serving
                  ? (isDark ? '#475569' : '#CBD5E1')
                  : counter.status === 'active'
                    ? (isDark && activeTheme.dot === '#18181B' ? '#60A5FA' : activeTheme.dot)
                    : '#EA580C';
                return (
                  <div className="relative w-[108px] h-[108px] flex items-center justify-center shrink-0">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                      <circle
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke={isDark ? '#1E293B' : '#E2E8F0'}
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
                    <div className="absolute inset-[10px] rounded-full bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border border-slate-100 dark:border-slate-700/80 shadow-[0_6px_18px_rgba(15,23,42,0.08)] dark:shadow-[0_6px_18px_rgba(0,0,0,0.45)] flex flex-col items-center justify-center transition-colors duration-300">
                      <span className="inline-flex items-center gap-1 font-label text-[9.5px] font-semibold tracking-[0.12em] text-[#71717A] dark:text-slate-400 uppercase leading-tight">
                        {serving && counter.status === 'active' && (
                          <span
                            className="w-1.5 h-1.5 rounded-full animate-pulse"
                            style={{ backgroundColor: isDark && activeTheme.dot === '#18181B' ? '#60A5FA' : activeTheme.dot }}
                          />
                        )}
                        Serving
                      </span>
                      <span className="mt-0.5 font-headline text-[20px] font-bold text-[#09090B] dark:text-white tabular-nums leading-tight">
                        {serving ? serving.id : '—'}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="w-full">
                <p className="font-title text-title-md text-navy dark:text-slate-100 transition-colors duration-300">
                  {serving ? serving.name : 'No active session'}
                </p>
                {serving ? (
                  <DetailPlatesGrid
                    items={[
                      { label: 'Enrollment', value: serving.enrollment, mono: true },
                      { label: 'Mobile', value: serving.mobile || '—', mono: true },
                      { label: 'Department', value: serving.dept || '—', mono: false },
                      { label: 'Academic Year', value: serving.year || '—', mono: false },
                      { label: 'Purpose', value: serving.purpose, mono: false },
                      { label: 'Time', value: serving.time || '—', mono: true }
                    ]}
                  />
                ) : (
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-slate-400 mt-1">
                    {tokens.length === 0
                      ? 'No tokens available in the queue.'
                      : 'Click Call Next to bring the next student to the counter.'}
                  </p>
                )}
              </div>
            </div>
            </div>
          </section>

          {/* Queue Management Table */}
          <section
            id="queue-management-section"
            className="h-full min-h-0 rounded-[10px] bg-white dark:bg-[#111827] border border-[#EAE8E1]/70 dark:border-slate-800 overflow-hidden flex flex-col transition-colors duration-300"
            style={{
              backgroundImage: isDark
                ? 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)'
                : 'radial-gradient(rgba(24, 24, 27, 0.075) 1px, transparent 1px)',
              backgroundSize: '18px 18px'
            }}
          >
          <div className="h-full flex flex-col">
          <div className="px-4 sm:px-5 py-4 border-b border-[#EAE8E1] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors duration-300">
            <h2 className="font-title text-title-lg text-navy dark:text-slate-100 whitespace-nowrap transition-colors duration-300">Queue Management</h2>
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap min-w-0">
              <div className="relative flex items-center flex-1 sm:flex-initial min-w-0">
                <span aria-hidden="true" className="material-symbols-outlined text-[17px] text-[#71717A] dark:text-slate-400 absolute left-2.5 pointer-events-none">search</span>
                <input
                  ref={searchInputRef}
                  type="search"
                  placeholder="Search token..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="min-h-[38px] w-full sm:w-[155px] xl:w-[215px] pl-8 pr-[58px] py-1.5 rounded-[8px] bg-[#FAFAFA] dark:bg-[#0F172A] hover:bg-white dark:hover:bg-[#1E293B]/60 focus:bg-white dark:focus:bg-[#0F172A] border border-[#E2E0D8] dark:border-slate-700 shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[12.5px] text-[#18181B] dark:text-slate-100 placeholder:text-[#71717A] dark:placeholder:text-slate-400 focus:border-[#A1A1AA] dark:focus:border-blue-500 focus:outline-none transition-colors duration-150"
                />
                <span aria-hidden="true" className="pointer-events-none absolute right-2 flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 text-[10px] font-medium text-[#71717A] dark:text-slate-300 bg-[#F4F4F5] dark:bg-slate-800 border border-[#E4E4E7] dark:border-slate-700 rounded-[4px] leading-none">
                    Ctrl
                  </kbd>
                  <kbd className="px-1.5 py-0.5 text-[10px] font-medium text-[#71717A] dark:text-slate-300 bg-[#F4F4F5] dark:bg-slate-800 border border-[#E4E4E7] dark:border-slate-700 rounded-[4px] leading-none">
                    K
                  </kbd>
                </span>
              </div>
              <div className="relative flex items-center shrink-0">
                <select
                  aria-label="Filter queue by status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className={`appearance-none min-h-[38px] pl-3 pr-8 py-1.5 rounded-[8px] bg-[#FAFAFA] dark:bg-[#0F172A] hover:bg-white dark:hover:bg-[#1E293B]/60 focus:bg-white dark:focus:bg-[#0F172A] border border-[#E2E0D8] dark:border-slate-700 shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[12.5px] font-medium focus:border-[#A1A1AA] dark:focus:border-blue-500 focus:outline-none transition-colors duration-150 cursor-pointer ${
                    filter === 'deleted_history' ? 'text-rose-600 dark:text-rose-400' : 'text-[#18181B] dark:text-slate-100'
                  }`}
                >
                  <option value="all" className="text-[#18181B] dark:text-slate-100">All Statuses</option>
                  <option value="waiting" className="text-[#18181B] dark:text-slate-100">Waiting</option>
                  <option value="serving" className="text-[#18181B] dark:text-slate-100">Process</option>
                  <option value="completed" className="text-[#18181B] dark:text-slate-100">Completed</option>
                  <option value="cancelled" className="text-[#18181B] dark:text-slate-100">Cancelled</option>
                  <option value="deleted_history" className="text-rose-600 dark:text-rose-400 font-medium">Deleted History ({deletedHistory.length})</option>
                </select>
                <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-[#71717A] dark:text-slate-400 absolute right-2.5 pointer-events-none">
                  expand_more
                </span>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden overscroll-x-none">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-white/90 dark:bg-[#111827]/95 backdrop-blur-md transition-colors duration-300">
                {filter === 'deleted_history' ? (
                  <tr className="border-b border-slate-100 dark:border-slate-800">
                    <th scope="col" className="px-3.5 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400">Token No.</th>
                    <th scope="col" className="px-3 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400">Name</th>
                    <th scope="col" className="px-3 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400">Reason</th>
                    <th scope="col" className="px-3.5 py-3 font-label text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <span>Time</span>
                        <div className="relative inline-flex items-center group/pdf">
                          <button
                            type="button"
                            onClick={handleDownloadDeletedPdf}
                            disabled={pdfDownloading}
                            aria-label="Download PDF"
                            className="inline-flex items-center justify-center p-0.5 text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 disabled:opacity-50 transition-colors duration-150 focus-visible:outline-none"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">picture_as_pdf</span>
                          </button>
                          <span
                            role="tooltip"
                            className="pointer-events-none absolute right-0 top-full mt-1.5 z-30 whitespace-nowrap rounded-[6px] bg-slate-900 dark:bg-slate-800 px-2 py-1 font-body text-[11px] font-medium normal-case tracking-normal text-white shadow-md opacity-0 translate-y-0.5 group-hover/pdf:opacity-100 group-hover/pdf:translate-y-0 transition-all duration-200 ease-out"
                          >
                            Download PDF
                          </span>
                        </div>
                      </div>
                    </th>
                  </tr>
                ) : (
                  <tr className="border-b border-slate-100 dark:border-slate-800">
                    <th scope="col" className="pl-3 pr-1.5 py-3 font-label text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400 whitespace-nowrap">Token No.</th>
                    <th scope="col" className="px-1.5 py-3 font-label text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400">Name</th>
                    <th scope="col" className="px-1.5 py-3 font-label text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400">Status</th>
                    <th scope="col" className="px-1.5 py-3 font-label text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400 whitespace-nowrap">Generated At</th>
                    <th scope="col" className="pl-1.5 pr-3 py-3 font-label text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400 text-right">Actions</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filter === 'deleted_history' ? (
                  filteredDeletedHistory.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-8 text-center font-body text-body-sm text-slate-400 dark:text-slate-500">
                        No deleted tokens in history.
                      </td>
                    </tr>
                  ) : (
                    filteredDeletedHistory.map((h, idx) => (
                      <tr key={`${h.id}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors duration-state-change">
                        <td className="px-3.5 py-3.5 font-mono text-mono-md text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">{h.id}</td>
                        <td className="px-3 py-3.5 font-title text-label-lg text-slate-900 dark:text-slate-100">{h.name}</td>
                        <td className="px-3 py-3.5">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm bg-status-red-container text-on-status-red-container dark:bg-rose-500/20 dark:text-rose-300">
                            {h.reason || 'Deleted'}
                          </span>
                        </td>
                        <td className="px-3.5 py-3.5 text-right font-mono text-body-sm text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">{h.time || '—'}</td>
                      </tr>
                    ))
                  )
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center font-body text-body-sm text-slate-400 dark:text-slate-500">
                      {tokens.length === 0 ? 'No tokens available' : 'No matching tokens found.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors duration-state-change">
                    <td className="pl-3 pr-1.5 py-3 font-mono text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">{t.id}</td>
                    <td className="px-1.5 py-3 font-title text-[13px] font-medium text-slate-900 dark:text-slate-100 leading-snug">{t.name}</td>
                    <td className="px-1.5 py-3">
                      <div className="flex flex-col items-start gap-0.5">
                        <StatusBadge status={t.status} />
                        {t.status === 'waiting' && (
                          <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {counter.status === 'closed' && !counter.preOpenActive
                              ? (counter.waitingForAdmin ? 'ETA: Waiting for Admin' : 'ETA: Unavailable')
                              : counter.status === 'paused'
                                ? 'ETA: On Hold'
                                : t.estSeconds !== null && t.estSeconds !== undefined
                                  ? `ETA: ~${formatEstWait(t.estSeconds)}`
                                  : 'ETA: Not Set'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-1.5 py-3 font-mono text-[11.5px] text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatGeneratedAt(t)}
                    </td>
                    <td className="pl-1.5 pr-3 py-3 text-right whitespace-nowrap">
                      <TokenRowActionsMenu
                        token={t}
                        onPreview={setPreviewTok}
                        onEdit={(tok) => setEditTok({ ...tok })}
                        onDelete={setDeleteTok}
                      />
                    </td>
                  </tr>
                ))
                )}
              </tbody>
            </table>
            {filter === 'deleted_history' && state?.historyPageInfo?.hasMore && (
              <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={handleLoadMoreHistory}
                  className="px-3.5 py-1.5 rounded-[8px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[12px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
                >
                  {loadingMore ? 'Loading...' : 'Load More History'}
                </button>
              </div>
            )}
            {filter !== 'deleted_history' && state?.tokensPageInfo?.hasMore && (
              <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={handleLoadMoreTokens}
                  className="px-3.5 py-1.5 rounded-[8px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[12px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
                >
                  {loadingMore ? 'Loading...' : 'Load Older Tokens'}
                </button>
              </div>
            )}
          </div>
          </div>
          </section>
        </div>
        </>
        )}
      </main>

      {/* Modal: Pause Session */}
      <AnimatedModal
        open={pauseOpen}
        onClose={() => setPauseOpen(false)}
        labelledBy="pause-session-title"
        panelClassName="bg-white dark:bg-[#111827] rounded-[16px] border border-slate-200/90 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl flex flex-col gap-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <span className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[21px]" aria-hidden="true">pause_circle</span>
            </span>
            <div>
              <h2 id="pause-session-title" className="font-title text-[17px] font-bold text-[#0F172A] dark:text-slate-100 leading-tight">
                Pause Queue Session
              </h2>
              <p className="mt-1 font-body text-[13px] text-[#64748B] dark:text-slate-400 leading-relaxed">
                Select a reason to display to students while the counter is paused.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close pause modal"
            onClick={() => setPauseOpen(false)}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5" role="radiogroup" aria-labelledby="pause-session-title">
          {[
            { val: 'Lunch Break', label: 'Lunch', desc: 'Temporary meal break', icon: 'restaurant' },
            { val: 'Staff Meeting', label: 'Meeting', desc: 'Brief administrative meeting', icon: 'groups' },
            { val: 'Counter Busy', label: 'Busy', desc: 'Clearing pending paperwork', icon: 'hourglass_top' }
          ].map((opt) => {
            const selected = pauseReason === opt.val;
            return (
              <label
                key={opt.val}
                className={`group flex items-center justify-between gap-3 p-3.5 rounded-[12px] border cursor-pointer transition-all duration-150 ${
                  selected
                    ? 'border-amber-500/80 bg-amber-50/70 dark:border-amber-500/70 dark:bg-amber-500/10 ring-1 ring-amber-500/25'
                    : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                }`}
              >
                <input
                  type="radio"
                  name="pauseReason"
                  value={opt.val}
                  checked={selected}
                  onChange={() => setPauseReason(opt.val)}
                  className="sr-only"
                />
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 transition-colors ${
                      selected
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-300'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[19px]" aria-hidden="true">{opt.icon}</span>
                  </span>
                  <div className="min-w-0">
                    <p className={`font-title text-[14px] font-semibold leading-tight ${
                      selected ? 'text-[#0F172A] dark:text-amber-100' : 'text-[#0F172A] dark:text-slate-100'
                    }`}>
                      {opt.label}
                    </p>
                    <p className="mt-0.5 font-body text-[12px] text-[#64748B] dark:text-slate-400 truncate">
                      {opt.desc}
                    </p>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                    selected
                      ? 'border-amber-600 bg-amber-600 dark:border-amber-500 dark:bg-amber-500'
                      : 'border-slate-300 dark:border-slate-600 bg-transparent'
                  }`}
                >
                  {selected && <span className="w-2 h-2 rounded-full bg-white" />}
                </span>
              </label>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => setPauseOpen(false)}
            className="min-h-[40px] px-4 rounded-[9px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-100 font-body text-[13px] font-semibold transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmPause}
            className="min-h-[40px] px-4 rounded-[9px] bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-600 text-white font-body text-[13px] font-semibold shadow-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">pause</span>
            <span>Pause Counter</span>
          </button>
        </div>
      </AnimatedModal>

      {/* Modal: Issue New Token */}
      <AnimatedModal
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        labelledBy="issue-token-title"
        panelClassName="bg-white dark:bg-[#111827] rounded-[16px] border border-slate-200/90 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl flex flex-col gap-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <span className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-500/15 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[21px]" aria-hidden="true">confirmation_number</span>
            </span>
            <div>
              <h2 id="issue-token-title" className="font-title text-[17px] font-bold text-[#0F172A] dark:text-slate-100 leading-tight">
                Issue Walk-in Token
              </h2>
              <p className="mt-1 font-body text-[13px] text-[#64748B] dark:text-slate-400 leading-relaxed">
                Enter student details to generate and add a new token to the queue.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close issue modal"
            onClick={() => setIssueOpen(false)}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <form onSubmit={handleIssueSubmit} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[12px] font-semibold text-[#334155] dark:text-slate-300">
              Student Full Name <span className="text-rose-500">*</span>
            </span>
            <div className="relative">
              <span className="material-symbols-outlined text-[18px] text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">
                person
              </span>
              <input
                type="text"
                required
                placeholder="Enter your name"
                value={issueForm.name}
                onChange={(e) => setIssueForm({ ...issueForm, name: e.target.value })}
                className="w-full min-h-[42px] pl-9 pr-3.5 rounded-[10px] border border-slate-200 dark:border-slate-700/90 bg-slate-50/60 dark:bg-[#0F172A] text-[13.5px] text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#0F172A] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all"
              />
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-[#334155] dark:text-slate-300">
                Enrollment No. <span className="text-rose-500">*</span>
              </span>
              <div className="relative">
                <span className="material-symbols-outlined text-[18px] text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">
                  badge
                </span>
                <input
                  type="text"
                  required
                  placeholder="Enter your enrollment no."
                  value={issueForm.enrollment}
                  onChange={(e) => setIssueForm({ ...issueForm, enrollment: e.target.value })}
                  className="w-full min-h-[42px] pl-9 pr-3.5 rounded-[10px] border border-slate-200 dark:border-slate-700/90 bg-slate-50/60 dark:bg-[#0F172A] font-mono text-[13px] uppercase placeholder:font-sans placeholder:normal-case text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#0F172A] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all"
                />
              </div>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-[#334155] dark:text-slate-300">
                Mobile No.
              </span>
              <div className="relative">
                <span className="material-symbols-outlined text-[18px] text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">
                  call
                </span>
                <input
                  type="tel"
                  maxLength={10}
                  placeholder="Enter your mobile no."
                  value={issueForm.mobile}
                  onChange={(e) => setIssueForm({ ...issueForm, mobile: e.target.value })}
                  className="w-full min-h-[42px] pl-9 pr-3.5 rounded-[10px] border border-slate-200 dark:border-slate-700/90 bg-slate-50/60 dark:bg-[#0F172A] font-mono text-[13px] placeholder:font-sans text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#0F172A] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all"
                />
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-[#334155] dark:text-slate-300">
                Department
              </span>
              <select
                value={issueForm.dept}
                onChange={(e) => setIssueForm({ ...issueForm, dept: e.target.value })}
                className="w-full min-h-[42px] px-3.5 rounded-[10px] border border-slate-200 dark:border-slate-700/90 bg-slate-50/60 dark:bg-[#0F172A] text-[13.5px] text-[#0F172A] dark:text-slate-100 focus:bg-white dark:focus:bg-[#0F172A] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all"
              >
                <option value="Computer Application">Computer Application</option>
                <option value="Computer Engineering">Computer Engineering</option>
                <option value="Information Technology">Information Technology</option>
                <option value="Mechanical Engineering">Mechanical Engineering</option>
                <option value="Civil Engineering">Civil Engineering</option>
                <option value="Electrical Engineering">Electrical Engineering</option>
                <option value="Management & Commerce">Management &amp; Commerce</option>
                <option value="Walk-in">Walk-in</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-[#334155] dark:text-slate-300">
                Academic Year
              </span>
              <select
                value={issueForm.year}
                onChange={(e) => setIssueForm({ ...issueForm, year: e.target.value })}
                className="w-full min-h-[42px] px-3.5 rounded-[10px] border border-slate-200 dark:border-slate-700/90 bg-slate-50/60 dark:bg-[#0F172A] text-[13.5px] text-[#0F172A] dark:text-slate-100 focus:bg-white dark:focus:bg-[#0F172A] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all"
              >
                <option value="First Year">First Year</option>
                <option value="Second Year">Second Year</option>
                <option value="Third Year">Third Year</option>
                <option value="Fourth Year">Fourth Year</option>
                <option value="Fifth Year">Fifth Year</option>
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[12px] font-semibold text-[#334155] dark:text-slate-300">
              Purpose of Visit
            </span>
            <select
              value={issueForm.purpose}
              onChange={(e) => setIssueForm({ ...issueForm, purpose: e.target.value })}
              className="w-full min-h-[42px] px-3.5 rounded-[10px] border border-slate-200 dark:border-slate-700/90 bg-slate-50/60 dark:bg-[#0F172A] text-[13.5px] text-[#0F172A] dark:text-slate-100 focus:bg-white dark:focus:bg-[#0F172A] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all"
            >
              <option value="Semester Tuition Fee">Semester Tuition Fee</option>
              <option value="Exam Form Fee">Exam Form Fee</option>
              <option value="Hostel & Mess Fee">Hostel &amp; Mess Fee</option>
              <option value="Library / Lab Fee">Library / Lab Fee</option>
              <option value="Bonafide / Certificate Fee">Bonafide / Certificate Fee</option>
              <option value="Scholarship / Fee Receipt">Scholarship / Fee Receipt</option>
            </select>
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-3 mt-1 border-t border-slate-100 dark:border-slate-800/80">
            <button
              type="button"
              onClick={() => setIssueOpen(false)}
              className="min-h-[40px] px-4 rounded-[9px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-100 font-body text-[13px] font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-[9px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-body text-[13px] font-semibold shadow-sm inline-flex items-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">add_circle</span>
              <span>Issue Token</span>
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Modal: Preview Token */}
      <AnimatedModal
        open={Boolean(previewTok)}
        onClose={() => setPreviewTok(null)}
        backdropClassName="bg-navy/50 dark:bg-black/70"
        panelClassName="max-w-md w-full flex flex-col gap-2"
      >
        {displayPreviewTok && (() => {
          const liveTok = tokens.find((t) => t.id === displayPreviewTok.id) || displayPreviewTok;
          const { serving: prevServing, ahead: prevAhead, isTerminal: prevTerminal } = computeQueueMetrics(tokens, liveTok);
          return (
            <>
              <div className="flex items-center justify-between px-1">
                <span className="font-title text-title-md text-white">Student Phone Preview</span>
                <button
                  type="button"
                  aria-label="Close preview"
                  onClick={() => setPreviewTok(null)}
                  className="w-8 h-8 rounded-full bg-white dark:bg-slate-800 text-navy dark:text-slate-100 shadow flex items-center justify-center hover:bg-light-surface-container-low dark:hover:bg-slate-700"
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
            </>
          );
        })()}
      </AnimatedModal>

      {/* Modal: Edit Student Token */}
      <AnimatedModal
        open={Boolean(editTok)}
        onClose={() => setEditTok(null)}
        panelClassName="bg-light-surface-container-lowest dark:bg-[#111827] dark:border dark:border-slate-800 rounded-xl max-w-md w-full p-gutter-lg shadow-xl flex flex-col gap-gutter-md"
      >
        {displayEditTok && (
          <>
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-navy dark:text-slate-100">Edit Token Details</h2>
              <button
                type="button"
                aria-label="Close edit modal"
                onClick={() => setEditTok(null)}
                className="w-8 h-8 rounded-full bg-light-surface-container-low dark:bg-slate-800 flex items-center justify-center text-navy dark:text-slate-100"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-slate-300">Student Name</span>
                <input
                  type="text"
                  required
                  value={displayEditTok.name}
                  onChange={(e) => setEditTok({ ...displayEditTok, name: e.target.value })}
                  className="min-h-[42px] px-3 rounded border border-light-outline-variant dark:border-slate-700 dark:bg-[#0F172A] text-body-md text-navy dark:text-slate-100 focus:border-royal focus:outline-none"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-slate-300">Enrollment No.</span>
                  <input
                    type="text"
                    required
                    value={displayEditTok.enrollment}
                    onChange={(e) => setEditTok({ ...displayEditTok, enrollment: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant dark:border-slate-700 dark:bg-[#0F172A] font-mono text-mono-md uppercase text-navy dark:text-slate-100 focus:border-royal focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-slate-300">Mobile No.</span>
                  <input
                    type="tel"
                    maxLength={10}
                    value={displayEditTok.mobile || ''}
                    onChange={(e) => setEditTok({ ...displayEditTok, mobile: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant dark:border-slate-700 dark:bg-[#0F172A] font-mono text-mono-md text-navy dark:text-slate-100 focus:border-royal focus:outline-none"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-slate-300">Department</span>
                  <select
                    value={displayEditTok.dept || 'Computer Application'}
                    onChange={(e) => setEditTok({ ...displayEditTok, dept: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant dark:border-slate-700 dark:bg-[#0F172A] text-body-md text-navy dark:text-slate-100 focus:border-royal focus:outline-none"
                  >
                    {displayEditTok.dept &&
                      ![
                        'Computer Application',
                        'Computer Engineering',
                        'Information Technology',
                        'Mechanical Engineering',
                        'Civil Engineering',
                        'Electrical Engineering',
                        'Management & Commerce',
                        'Walk-in'
                      ].includes(displayEditTok.dept) && (
                        <option value={displayEditTok.dept}>{displayEditTok.dept}</option>
                      )}
                    <option value="Computer Application">Computer Application</option>
                    <option value="Computer Engineering">Computer Engineering</option>
                    <option value="Information Technology">Information Technology</option>
                    <option value="Mechanical Engineering">Mechanical Engineering</option>
                    <option value="Civil Engineering">Civil Engineering</option>
                    <option value="Electrical Engineering">Electrical Engineering</option>
                    <option value="Management & Commerce">Management &amp; Commerce</option>
                    <option value="Walk-in">Walk-in</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-slate-300">Academic Year</span>
                  <select
                    value={displayEditTok.year || 'First Year'}
                    onChange={(e) => setEditTok({ ...displayEditTok, year: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant dark:border-slate-700 dark:bg-[#0F172A] text-body-md text-navy dark:text-slate-100 focus:border-royal focus:outline-none"
                  >
                    <option value="First Year">First Year</option>
                    <option value="Second Year">Second Year</option>
                    <option value="Third Year">Third Year</option>
                    <option value="Fourth Year">Fourth Year</option>
                    <option value="Fifth Year">Fifth Year</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-slate-300">Purpose</span>
                  <select
                    value={displayEditTok.purpose}
                    onChange={(e) => setEditTok({ ...displayEditTok, purpose: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant dark:border-slate-700 dark:bg-[#0F172A] text-body-md text-navy dark:text-slate-100 focus:border-royal focus:outline-none"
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
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-slate-300">Status</span>
                  <select
                    value={displayEditTok.status}
                    onChange={(e) => setEditTok({ ...displayEditTok, status: e.target.value })}
                    className="min-h-[42px] px-3 rounded border border-light-outline-variant dark:border-slate-700 dark:bg-[#0F172A] text-body-md text-navy dark:text-slate-100 focus:border-royal focus:outline-none"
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
                  className="min-h-[44px] px-4 rounded bg-light-surface-container-low dark:bg-slate-800 text-navy dark:text-slate-100 font-label text-label-lg"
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
          </>
        )}
      </AnimatedModal>

      {/* Modal: Delete Token Confirmation */}
      <AnimatedModal
        open={Boolean(deleteTok)}
        onClose={() => setDeleteTok(null)}
        panelClassName="bg-light-surface-container-lowest dark:bg-[#111827] dark:border dark:border-slate-800 rounded-xl max-w-sm w-full p-gutter-lg shadow-xl flex flex-col gap-gutter-md"
      >
        {displayDeleteTok && (
          <>
            <h2 className="font-title text-title-lg text-navy dark:text-slate-100">Delete token from queue?</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-slate-400">
              Token {displayDeleteTok.id} ({displayDeleteTok.name}) will be removed from the active queue and moved to Deleted History.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTok(null)}
                className="min-h-[44px] px-4 rounded bg-light-surface-container-low dark:bg-slate-800 text-navy dark:text-slate-100 font-label text-label-lg"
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
          </>
        )}
      </AnimatedModal>

      {/* Modal: Deleted History */}
      <AnimatedModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        panelClassName="bg-light-surface-container-lowest dark:bg-[#111827] dark:border dark:border-slate-800 rounded-xl max-w-lg w-full p-gutter-lg shadow-xl flex flex-col gap-gutter-md"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-title text-title-lg text-navy dark:text-slate-100">Deleted &amp; Cancelled History</h2>
          <button
            type="button"
            aria-label="Close history"
            onClick={() => setHistoryOpen(false)}
            className="w-8 h-8 rounded-full bg-light-surface-container-low dark:bg-slate-800 flex items-center justify-center text-navy dark:text-slate-100"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div className="flex flex-col divide-y divide-light-outline-variant/40 dark:divide-slate-800 max-h-72 overflow-y-auto">
          {deletedHistory.length === 0 ? (
            <p className="py-4 text-center font-body text-body-sm text-light-on-surface-variant dark:text-slate-400">
              No deleted or cancelled tokens yet.
            </p>
          ) : (
            deletedHistory.map((h, i) => (
              <div key={`${h.id}-${i}`} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-title text-label-lg text-navy dark:text-slate-100">{h.id} — {h.name}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-slate-400">{h.reason} • {h.purpose}</p>
                </div>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-slate-400 tabular-nums">{h.time}</span>
              </div>
            ))
          )}
        </div>
      </AnimatedModal>

      <AnimatedModal
        open={closeConfirmOpen}
        onClose={() => setCloseConfirmOpen(false)}
        labelledBy="close-counter-title"
        panelClassName="bg-white dark:bg-[#111827] rounded-[14px] border border-slate-200 dark:border-slate-800 max-w-sm w-full p-5 shadow-xl flex flex-col gap-3.5"
      >
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">lock</span>
          </span>
          <div>
            <h2 id="close-counter-title" className="font-title text-[16px] font-bold text-[#0F172A] dark:text-slate-100">
              Close counter?
            </h2>
            <p className="mt-1 font-body text-[13px] text-[#64748B] dark:text-slate-400">
              Closing the counter will disable Next and Previous controls until you reopen it.
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => setCloseConfirmOpen(false)}
            className="min-h-[38px] px-4 rounded-[8px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-100 font-body text-[13px] font-semibold transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCloseCounter}
            className="min-h-[38px] px-4 rounded-[8px] bg-rose-600 hover:bg-rose-700 text-white font-body text-[13px] font-semibold transition-colors"
          >
            Close Counter
          </button>
        </div>
      </AnimatedModal>

      <AnimatedModal
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        labelledBy="reset-queue-title"
        panelClassName="bg-white dark:bg-[#111827] rounded-[14px] border border-slate-200 dark:border-slate-800 max-w-sm w-full p-5 shadow-xl flex flex-col gap-3.5"
      >
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">restart_alt</span>
          </span>
          <div>
            <h2 id="reset-queue-title" className="font-title text-[16px] font-bold text-[#0F172A] dark:text-slate-100">
              Reset entire queue?
            </h2>
            <p className="mt-1 font-body text-[13px] text-[#64748B] dark:text-slate-400">
              All active tokens will be moved to Deleted History and numbering will restart from F-001.
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => setResetConfirmOpen(false)}
            className="min-h-[38px] px-4 rounded-[8px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-100 font-body text-[13px] font-semibold transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleResetQueue}
            className="min-h-[38px] px-4 rounded-[8px] bg-rose-600 hover:bg-rose-700 text-white font-body text-[13px] font-semibold transition-colors"
          >
            Reset Queue
          </button>
        </div>
      </AnimatedModal>

      <AdminEditProfileModal
        open={profileEditOpen}
        admin={admin}
        onClose={() => setProfileEditOpen(false)}
        onSaved={(updated) => setState(updated)}
        onNotify={showToast}
      />

      <CounterSettingsModal
        open={settingsOpen}
        counter={counter}
        collegeName={state?.collegeName || counter.collegeName}
        onClose={() => setSettingsOpen(false)}
        onSaved={(updated) => setState(updated)}
        onNotify={showToast}
      />

      <LogoutConfirmModal
        open={logoutConfirmOpen}
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={async () => {
          setLogoutConfirmOpen(false);
          await api.adminLogout();
          navigate('/admin/login');
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-[60] max-w-sm flex items-center gap-2.5 px-4 py-3 rounded-[12px] border shadow-[0_14px_32px_-8px_rgba(15,23,42,0.2)] transition-all duration-200 ${
            toast.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/90 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              : 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
            {toast.type === 'error' ? 'error' : 'check_circle'}
          </span>
          <p className="font-body text-[13px] font-medium leading-snug">{toast.message}</p>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
            className="ml-1 w-6 h-6 rounded-full hover:bg-black/5 flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}
    </div>
  );
}
