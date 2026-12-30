import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { subscribeQueueRealtime } from '../socket.js';
import { formatClockIst } from '../components/TokenPassCard.jsx';

const UI_META_KEY = 'smartcampus_ui_meta_v1';

function readCachedUiMeta() {
  try {
    const raw = sessionStorage.getItem(UI_META_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function StudentJoinQueue() {
  const navigate = useNavigate();
  const [state, setState] = useState(() => readCachedUiMeta());
  const [form, setForm] = useState({
    name: '',
    enrollment: '',
    mobile: '',
    dept: '',
    year: '',
    purpose: ''
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [socketConnected, setSocketConnected] = useState(false);

  const loadState = async () => {
    try {
      const data = await api.getState({ scope: 'public' });
      setState(data);
      try {
        sessionStorage.setItem(
          UI_META_KEY,
          JSON.stringify({
            collegeName: data?.collegeName,
            counter: data?.counter
              ? {
                  number: data.counter.number,
                  name: data.counter.name,
                  location: data.counter.location,
                  hours: data.counter.hours
                }
              : undefined
          })
        );
      } catch {
        // ignore storage quota
      }
    } catch {
      // ignore transient error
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
      onUpdate: (payload) => {
        if (payload?.snapshot) {
          setState((prev) => ({
            ...(prev || {}),
            ...payload.snapshot
          }));
          return;
        }
        loadState();
      },
      onConnectionChange: (connected) => setSocketConnected(connected)
    });
    return () => {
      if (bc) bc.close();
      unsubSocket();
    };
  }, []);

  useEffect(() => {
    const intervalMs = socketConnected ? 20000 : 5000;
    const timer = setInterval(loadState, intervalMs);
    return () => clearInterval(timer);
  }, [socketConnected]);

  const counter = state?.counter;
  const counterStatus = counter?.status || 'closed';
  const pauseReason = counter?.pauseReason || '';
  const hours =
    counter?.hours && counter.hours !== 'Not Configured'
      ? counter.hours
      : 'Operating hours not set';
  const rawCollegeName = state?.collegeName || counter?.collegeName || '';
  const displayCollegeName =
    !rawCollegeName || rawCollegeName === 'Enter College Name'
      ? 'College details not configured'
      : rawCollegeName;
  const counterLabel = counter?.number
    ? String(counter.number).toLowerCase().startsWith('counter')
      ? counter.number
      : `Counter ${counter.number}`
    : 'Counter 01';
  const counterTitle = `${counterLabel} • ${counter?.name || 'Main Counter'}`;
  const isPreOpen = Boolean(
    counterStatus === 'closed' &&
    !counter?.adminClosed &&
    counter?.preOpenBooking !== false &&
    (counter?.preOpenActive || counter?.waitingForAdmin)
  );
  const isScheduledPreOpen = Boolean(
    counterStatus === 'closed' &&
    !counter?.adminClosed &&
    counter?.autoStart === true &&
    counter?.preOpenActive &&
    counter?.scheduledOpenMs
  );
  const isManualNotStarted = Boolean(
    counterStatus === 'closed' &&
    !counter?.adminClosed &&
    counter?.autoStart !== true &&
    isPreOpen
  );
  const isDisabled = counterStatus !== 'active' && !isPreOpen;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isDisabled || submitting) return;

    const nextErr = {
      name: !/^[A-Za-z\s]{3,}$/.test(form.name.trim()),
      enrollment: !/^[A-Za-z0-9]{4,20}$/.test(form.enrollment.trim()),
      mobile: !/^[0-9]{10}$/.test(form.mobile.trim()),
      dept: !form.dept,
      year: !form.year,
      purpose: !form.purpose
    };
    setErrors(nextErr);
    if (Object.values(nextErr).some(Boolean)) return;

    try {
      setSubmitting(true);
      setSubmitError('');
      await api.createToken(
        {
          name: form.name.trim(),
          enrollment: form.enrollment.trim().toUpperCase(),
          mobile: form.mobile.trim(),
          dept: form.dept,
          year: form.year,
          purpose: form.purpose
        },
        { saveAsMyToken: true }
      );
      navigate('/token');
    } catch (err) {
      setSubmitError(err?.message || 'Unable to generate token. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="h-[100dvh] overflow-hidden bg-[#F4F7FB] flex flex-col"
      style={{
        backgroundImage: 'radial-gradient(rgba(15, 41, 92, 0.06) 1px, transparent 1px)',
        backgroundSize: '18px 18px'
      }}
    >
      <header className="shrink-0 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-[10px] bg-[#0F295C] text-white flex items-center justify-center shrink-0 shadow-sm">
              <span className="material-symbols-outlined text-[19px]">school</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-title text-[14px] font-bold text-[#0F295C] leading-tight whitespace-nowrap truncate">
                {displayCollegeName}
              </p>
              <p className="font-body text-[11.5px] text-slate-500 whitespace-nowrap truncate">
                {counterTitle}
              </p>
            </div>
          </div>

          {counterStatus === 'paused' ? (
            <span role="status" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-700 shrink-0">
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
              <span className="font-label text-[11px] font-semibold">
                {pauseReason ? `Paused (${pauseReason})` : 'Paused'}
              </span>
            </span>
          ) : isPreOpen ? (
            <span role="status" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-[#1D4ED8] shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#2563EB]"></span>
              <span className="font-label text-[11px] font-semibold">
                {counter?.waitingForAdmin ? 'Waiting for Admin' : 'Scheduled'}
              </span>
            </span>
          ) : counterStatus === 'closed' ? (
            <span role="status" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200/80 text-rose-700 shrink-0">
              <span className="w-2 h-2 rounded-full bg-rose-500"></span>
              <span className="font-label text-[11px] font-semibold">Closed</span>
            </span>
          ) : (
            <span role="status" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 shrink-0">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="font-label text-[11px] font-semibold">Active</span>
            </span>
          )}
        </div>
      </header>

      <main className="flex-1 min-h-0 max-w-md w-full mx-auto px-3.5 py-2.5 flex flex-col justify-center overflow-hidden">
        <section className="bg-white border border-slate-200/90 rounded-[22px] shadow-[0_16px_38px_-12px_rgba(15,41,92,0.12)] overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#0F295C] via-[#1D4ED8] to-[#3B82F6]" />
          <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-slate-100 flex items-center gap-3">
            <span className="w-10 h-10 rounded-[12px] bg-[#EFF6FF] border border-blue-100 text-[#2563EB] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">confirmation_number</span>
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="font-headline text-[17.5px] font-bold text-[#0F172A] leading-tight">
                Join Fees Queue
              </h1>
              <p className="mt-0.5 font-body text-[11.5px] text-slate-500 leading-snug truncate">
                {hours}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="p-4 sm:p-5 flex flex-col gap-2.5">
            {isScheduledPreOpen && (
              <div
                role="status"
                className="px-3 py-2 rounded-[10px] bg-blue-50/90 border border-blue-200/80 flex items-center gap-2.5"
              >
                <span className="material-symbols-outlined text-[18px] text-[#2563EB] shrink-0" aria-hidden="true">
                  schedule
                </span>
                <div className="min-w-0">
                  <p className="font-label text-[10.5px] font-bold tracking-wider uppercase text-[#1D4ED8] leading-tight">
                    COUNTER SCHEDULED TO OPEN
                  </p>
                  <p className="font-body text-[12px] text-[#0F295C] leading-snug">
                    Counter will open at {formatClockIst(counter.scheduledOpenMs)}.
                  </p>
                </div>
              </div>
            )}

            {isManualNotStarted && (
              <div
                role="status"
                className="px-3 py-2 rounded-[10px] bg-amber-50/90 border border-amber-200/80 flex items-center gap-2.5"
              >
                <span className="material-symbols-outlined text-[18px] text-amber-600 shrink-0" aria-hidden="true">
                  hourglass_top
                </span>
                <div className="min-w-0">
                  <p className="font-label text-[10.5px] font-bold tracking-wider uppercase text-amber-800 leading-tight">
                    WAITING FOR ADMIN
                  </p>
                  <p className="font-body text-[12px] text-amber-900 leading-snug">
                    Counter has not been opened by the admin yet.
                  </p>
                </div>
              </div>
            )}

            {submitError && (
              <div role="alert" className="px-3 py-2 rounded-[10px] bg-rose-50 border border-rose-200 text-[12px] text-rose-700 font-medium">
                {submitError}
              </div>
            )}

            <label className="flex flex-col gap-1">
              <span className="font-label text-[11.5px] font-semibold text-[#334155]">
                Student Name <span className="text-rose-500">*</span>
              </span>
              <div className="relative">
                <span className="material-symbols-outlined text-[17px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">
                  person
                </span>
                <input
                  id="join-name"
                  type="text"
                  placeholder="Enter your full name"
                  disabled={isDisabled}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value.replace(/[^A-Za-z\s]/g, '') })}
                  aria-invalid={errors.name ? 'true' : undefined}
                  className="w-full min-h-[40px] sm:min-h-[42px] pl-9 pr-3 rounded-[11px] border border-slate-200/90 bg-slate-50/60 text-[13px] text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>
              {errors.name && (
                <span role="alert" className="font-body text-[11px] text-rose-600">
                  Please enter your full name using alphabets only (at least 3 letters).
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[11.5px] font-semibold text-[#334155]">
                Enrollment Number <span className="text-rose-500">*</span>
              </span>
              <div className="relative">
                <span className="material-symbols-outlined text-[17px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">
                  badge
                </span>
                <input
                  id="join-enrollment"
                  type="text"
                  placeholder="Enter your enrollment no."
                  disabled={isDisabled}
                  value={form.enrollment}
                  onChange={(e) => setForm({ ...form, enrollment: e.target.value.replace(/[^A-Za-z0-9]/g, '') })}
                  aria-invalid={errors.enrollment ? 'true' : undefined}
                  className="w-full min-h-[40px] sm:min-h-[42px] pl-9 pr-3 rounded-[11px] border border-slate-200/90 bg-slate-50/60 font-mono text-[12.5px] uppercase placeholder:font-sans placeholder:normal-case text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>
              {errors.enrollment && (
                <span role="alert" className="font-body text-[11px] text-rose-600">
                  Enter a valid enrollment number (4–20 characters).
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[11.5px] font-semibold text-[#334155]">
                Mobile Number <span className="text-rose-500">*</span>
              </span>
              <div className="relative">
                <span className="material-symbols-outlined text-[17px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">
                  call
                </span>
                <input
                  id="join-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="Enter 10-digit mobile no."
                  disabled={isDisabled}
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                  aria-invalid={errors.mobile ? 'true' : undefined}
                  className="w-full min-h-[40px] sm:min-h-[42px] pl-9 pr-3 rounded-[11px] border border-slate-200/90 bg-slate-50/60 font-mono text-[12.5px] placeholder:font-sans text-[#0F172A] placeholder:text-slate-400 tabular-nums focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>
              {errors.mobile && (
                <span role="alert" className="font-body text-[11px] text-rose-600">
                  Enter a valid 10-digit mobile number.
                </span>
              )}
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11.5px] font-semibold text-[#334155]">
                  Department <span className="text-rose-500">*</span>
                </span>
                <select
                  id="join-dept"
                  disabled={isDisabled}
                  value={form.dept}
                  onChange={(e) => setForm({ ...form, dept: e.target.value })}
                  aria-invalid={errors.dept ? 'true' : undefined}
                  className={`w-full min-h-[40px] sm:min-h-[42px] px-2.5 rounded-[11px] border border-slate-200/90 bg-slate-50/60 text-[12.5px] sm:text-[13px] focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all disabled:opacity-60 disabled:cursor-not-allowed ${
                    form.dept ? 'text-[#0F172A]' : 'text-slate-400'
                  }`}
                >
                  <option value="">Select dept.</option>
                  <option value="Computer Application" className="text-[#0F172A]">Computer Application</option>
                  <option value="Computer Engineering" className="text-[#0F172A]">Computer Engineering</option>
                  <option value="Information Technology" className="text-[#0F172A]">Information Technology</option>
                  <option value="Mechanical Engineering" className="text-[#0F172A]">Mechanical Engineering</option>
                  <option value="Civil Engineering" className="text-[#0F172A]">Civil Engineering</option>
                  <option value="Electrical Engineering" className="text-[#0F172A]">Electrical Engineering</option>
                  <option value="Management & Commerce" className="text-[#0F172A]">Management &amp; Commerce</option>
                </select>
                {errors.dept && (
                  <span role="alert" className="font-body text-[11px] text-rose-600">
                    Required
                  </span>
                )}
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[11.5px] font-semibold text-[#334155]">
                  Academic Year <span className="text-rose-500">*</span>
                </span>
                <select
                  id="join-year"
                  disabled={isDisabled}
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: e.target.value })}
                  aria-invalid={errors.year ? 'true' : undefined}
                  className={`w-full min-h-[40px] sm:min-h-[42px] px-2.5 rounded-[11px] border border-slate-200/90 bg-slate-50/60 text-[12.5px] sm:text-[13px] focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all disabled:opacity-60 disabled:cursor-not-allowed ${
                    form.year ? 'text-[#0F172A]' : 'text-slate-400'
                  }`}
                >
                  <option value="">Select year</option>
                  <option value="First Year" className="text-[#0F172A]">First Year</option>
                  <option value="Second Year" className="text-[#0F172A]">Second Year</option>
                  <option value="Third Year" className="text-[#0F172A]">Third Year</option>
                  <option value="Fourth Year" className="text-[#0F172A]">Fourth Year</option>
                  <option value="Fifth Year" className="text-[#0F172A]">Fifth Year</option>
                </select>
                {errors.year && (
                  <span role="alert" className="font-body text-[11px] text-rose-600">
                    Required
                  </span>
                )}
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[11.5px] font-semibold text-[#334155]">
                Purpose of Visit <span className="text-rose-500">*</span>
              </span>
              <div className="relative">
                <span className="material-symbols-outlined text-[17px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">
                  receipt_long
                </span>
                <select
                  id="join-purpose"
                  disabled={isDisabled}
                  value={form.purpose}
                  onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  aria-invalid={errors.purpose ? 'true' : undefined}
                  className={`w-full min-h-[40px] sm:min-h-[42px] pl-9 pr-3 rounded-[11px] border border-slate-200/90 bg-slate-50/60 text-[13px] focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-all disabled:opacity-60 disabled:cursor-not-allowed ${
                    form.purpose ? 'text-[#0F172A]' : 'text-slate-400'
                  }`}
                >
                  <option value="">Select fee purpose</option>
                  <option value="Semester Tuition Fee" className="text-[#0F172A]">Semester Tuition Fee</option>
                  <option value="Exam Form Fee" className="text-[#0F172A]">Exam Form Fee</option>
                  <option value="Hostel & Mess Fee" className="text-[#0F172A]">Hostel &amp; Mess Fee</option>
                  <option value="Library / Lab Fee" className="text-[#0F172A]">Library / Lab Fee</option>
                  <option value="Bonafide / Certificate Fee" className="text-[#0F172A]">Bonafide / Certificate Fee</option>
                  <option value="Scholarship / Fee Receipt" className="text-[#0F172A]">Scholarship / Fee Receipt</option>
                </select>
              </div>
              {errors.purpose && (
                <span role="alert" className="font-body text-[11px] text-rose-600">
                  Please choose the purpose of your visit.
                </span>
              )}
            </label>

            <button
              type="submit"
              disabled={isDisabled || submitting}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-[12px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-body text-[13.5px] font-semibold shadow-[0_6px_16px_-4px_rgba(37,99,235,0.45)] enabled:active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 transition-all duration-200 disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed mt-0.5"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">confirmation_number</span>
              <span>
                {submitting
                  ? 'Issuing Token...'
                  : counterStatus === 'paused'
                    ? 'Queue Paused'
                    : counterStatus === 'closed' && !isPreOpen
                      ? 'Counter Closed'
                      : 'Get Token'}
              </span>
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
