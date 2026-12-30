import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, clearAdminToken, getAdminToken } from '../api.js';
import { DASHBOARD_THEMES, getSavedAdminTheme } from '../theme.js';

function GlowCard({ as: Tag = 'section', className = '', innerClassName = '', innerStyle, children, ...props }) {
  const cardRef = useRef(null);
  const [hovered, setHovered] = useState(false);

  return (
    <Tag
      ref={cardRef}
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
          background: 'radial-gradient(280px circle at var(--cx, -999px) var(--cy, -999px), rgba(24, 24, 27, 0.53), transparent 70%)'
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
            background: 'radial-gradient(320px circle at var(--cx, -999px) var(--cy, -999px), rgba(24, 24, 27, 0.05), transparent 70%)'
          }}
        />
        <div className="relative z-10 h-full flex flex-col">{children}</div>
      </div>
    </Tag>
  );
}

export default function AdminProfile() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsAuth, setNeedsAuth] = useState(false);
  const [saving, setSaving] = useState(false);
  const activeTheme = DASHBOARD_THEMES[getSavedAdminTheme()] || DASHBOARD_THEMES.cobalt;
  const [form, setForm] = useState({
    name: 'Administrator',
    email: '',
    phone: '',
    department: '',
    role: 'Counter Administrator',
    counterNumber: '01',
    counterName: 'Main Counter',
    collegeName: 'Enter College Name',
    location: 'Main Building',
    openTime: '',
    closeTime: '',
    avatar: '',
    waitMin: '0',
    waitSeconds: '0',
    waitSec: '0',
    authPassword: ''
  });

  useEffect(() => {
    if (!getAdminToken()) {
      navigate('/admin/login', { replace: true });
      return;
    }
    api.getState().then((data) => {
      if (!data?.admin) {
        clearAdminToken();
        navigate('/admin/login', { replace: true });
        return;
      }
      const avgSec = 0; // removed avgWaitSeconds setting
      setForm((prev) => ({
        ...prev,
        name: data.admin?.name || 'Administrator',
        email: data.admin?.email || '',
        phone: data.admin?.phone || '',
        department: data.admin?.department || data.counter?.department || '',
        role: data.admin?.role || 'Counter Administrator',
        counterNumber: data.counter?.number || '01',
        counterName: data.counter?.name || 'Main Counter',
        collegeName: data.collegeName || data.counter?.collegeName || 'Enter College Name',
        location: data.counter?.location || 'Main Building',
        avatar: data.admin?.avatar || '',
        avatarVariants: data.admin?.avatarVariants || null,
        openTime: data.counter?.openTime || '',
        closeTime: data.counter?.closeTime || ''
      }));
    }).catch(() => {});
  }, []);

  const initials = form.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || 'RD';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSavedBanner(false);
    setErrorMsg('');

    if (form.name.trim().length < 2 || !form.email.trim().includes('@')) {
      setErrorMsg('Please enter a valid admin name and email address.');
      return;
    }
    if (form.collegeName.trim().length < 2 || form.location.trim().length < 2 || form.department.trim().length < 2) {
      setErrorMsg('Please fill in College Name, Department, and Counter Location.');
      return;
    }
    if (form.counterNumber.trim().length < 1 || form.counterName.trim().length < 2) {
      setErrorMsg('Please enter Counter Number and Counter Name.');
      return;
    }
    if (!form.openTime || !form.closeTime || form.closeTime <= form.openTime) {
      setErrorMsg('Closing Time must be later than Opening Time.');
      return;
    }
    if (needsAuth && !form.authPassword) {
      setErrorMsg('Please enter your admin password below to authorize saving changes.');
      return;
    }

    setSaving(true);
    try {
      await api.updateAdminProfile({
        admin: {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          department: form.department.trim()
        },
        counter: {
          number: form.counterNumber.trim(),
          name: form.counterName.trim(),
          collegeName: form.collegeName.trim(),
          department: form.department.trim(),
          location: form.location.trim(),
          openTime: form.openTime,
          closeTime: form.closeTime
        },
        authPassword: form.authPassword || ''
      });
      setNeedsAuth(false);
      setForm((prev) => ({ ...prev, authPassword: '' }));
      setSavedBanner(true);
    } catch (err) {
      if (err.status === 401 && !needsAuth) {
        setNeedsAuth(true);
        setErrorMsg('Please enter your admin password below to authorize saving changes.');
      } else {
        setErrorMsg(err.message || 'Failed to save profile and counter settings.');
      }
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'min-h-[42px] px-3.5 py-2 rounded-[8px] bg-[#FAFAFA] hover:bg-white focus:bg-white border border-[#E2E0D8] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[13.5px] text-[#18181B] focus:border-[#A1A1AA] focus:outline-none transition-colors duration-150';

  return (
    <div className={`min-h-screen flex flex-col lg:flex-row transition-colors duration-300 ${activeTheme.canvas}`}>
      {/* Expandable Floating Left Sidebar matching Dashboard */}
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
                className="flex items-center gap-3 px-2.5 py-2 rounded-[10px] text-[#52525B] hover:bg-black/[0.06] hover:text-[#141416] transition-all duration-200"
              >
                <span className="material-symbols-outlined text-[19px] shrink-0">dashboard</span>
                <span className="font-body text-[13.5px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
                  Counter Console
                </span>
              </Link>
            </nav>
          </div>
        </div>

        <div className="hidden lg:flex flex-col gap-1.5 pt-2.5 border-t border-black/10">
          <Link
            to="/admin/profile"
            className="flex items-center gap-3 px-2.5 py-2 rounded-[10px] bg-white text-[#141416] shadow-sm transition-all duration-200"
          >
            <span className="material-symbols-outlined text-[19px] shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>person</span>
            <span className="font-body text-[13.5px] font-medium whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
              Admin Profile
            </span>
          </Link>
          <button
            type="button"
            onClick={() => {
              clearAdminToken();
              navigate('/admin/login');
            }}
            className="flex items-center gap-3 px-2.5 py-2.5 rounded-[10px] bg-[#141416] text-white hover:bg-[#27272A] shadow-sm transition-all duration-200 text-left"
          >
            <span className="material-symbols-outlined text-[19px] shrink-0">logout</span>
            <span className="font-body text-[13.5px] font-semibold whitespace-nowrap lg:opacity-0 lg:group-hover/sidebar:opacity-100 transition-opacity duration-200">
              Sign Out
            </span>
          </button>
        </div>
      </aside>

      <main className="flex-1 p-gutter-md lg:py-5 lg:pr-8 lg:pl-[92px] flex flex-col gap-3.5 w-full">
        <GlowCard as="header" innerClassName="px-4 py-2.5">
          <div className="flex flex-col gap-0.5">
            <h1 className="font-headline text-[18px] font-bold leading-tight text-[#141416]">Admin Profile</h1>
            <p className="font-body text-body-sm text-[#71717A]">
              Manage your administrator contact details and assigned fees counter configuration.
            </p>
          </div>
        </GlowCard>

        {savedBanner && (
          <div
            role="status"
            className="rounded-[10px] p-3.5 border bg-status-green-container text-on-status-green-container border-status-green/30 flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[20px]">check_circle</span>
            <p className="font-title text-label-lg">Profile and counter configuration updated.</p>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-[10px] p-3.5 border bg-rose-50 text-rose-800 border-rose-200 flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[20px]">error</span>
            <p className="font-body text-[13px] font-medium">{errorMsg}</p>
          </div>
        )}

        <GlowCard innerClassName="px-5 py-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-[#141416] text-white flex items-center justify-center font-headline text-title-lg shrink-0 overflow-hidden">
              {form.avatar ? (
                <img
                  src={form.avatarVariants?.medium || form.avatar}
                  srcSet={
                    form.avatarVariants
                      ? `${form.avatarVariants.small} 64w, ${form.avatarVariants.medium} 192w, ${form.avatarVariants.large} 512w`
                      : undefined
                  }
                  sizes="56px"
                  alt={form.name}
                  width={56}
                  height={56}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            <div>
              <p className="font-title text-title-lg text-[#141416]">{form.name}</p>
              <p className="font-body text-body-sm text-[#71717A]">{form.role} • {form.department}</p>
            </div>
          </div>
        </GlowCard>

        <GlowCard
          as="div"
          innerClassName="p-5"
          innerStyle={{
            backgroundImage: 'radial-gradient(rgba(24, 24, 27, 0.075) 1px, transparent 1px)',
            backgroundSize: '18px 18px'
          }}
        >
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B]">Admin Name</span>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => { setForm({ ...form, name: e.target.value }); setSavedBanner(false); }}
                  className={inputCls}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B]">Email</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => { setForm({ ...form, email: e.target.value }); setSavedBanner(false); }}
                  className={inputCls}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B]">Phone Number</span>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => { setForm({ ...form, phone: e.target.value }); setSavedBanner(false); }}
                  className={inputCls}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B]">Department</span>
                <input
                  type="text"
                  value={form.department}
                  onChange={(e) => { setForm({ ...form, department: e.target.value }); setSavedBanner(false); }}
                  className={inputCls}
                />
              </label>
            </div>

            <div className="pt-4 border-t border-[#EAE8E1] grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1 md:col-span-2">
                <span className="font-label text-[12px] font-medium text-[#52525B]">College Name</span>
                <input
                  type="text"
                  value={form.collegeName}
                  onChange={(e) => { setForm({ ...form, collegeName: e.target.value }); setSavedBanner(false); }}
                  className={inputCls}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B]">Counter Number</span>
                <input
                  type="text"
                  value={form.counterNumber}
                  onChange={(e) => { setForm({ ...form, counterNumber: e.target.value }); setSavedBanner(false); }}
                  className={inputCls}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B]">Counter Name</span>
                <input
                  type="text"
                  value={form.counterName}
                  onChange={(e) => { setForm({ ...form, counterName: e.target.value }); setSavedBanner(false); }}
                  className={inputCls}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B]">Counter Location</span>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => { setForm({ ...form, location: e.target.value }); setSavedBanner(false); }}
                  className={inputCls}
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-medium text-[#52525B]">Opening Time</span>
                  <input
                    type="time"
                    value={form.openTime}
                    onChange={(e) => { setForm({ ...form, openTime: e.target.value }); setSavedBanner(false); }}
                    className={inputCls}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-medium text-[#52525B]">Closing Time</span>
                  <input
                    type="time"
                    value={form.closeTime}
                    onChange={(e) => { setForm({ ...form, closeTime: e.target.value }); setSavedBanner(false); }}
                    className={inputCls}
                  />
                </label>
              </div>
            </div>

            {needsAuth && (
              <label className="flex flex-col gap-1 p-3.5 rounded-[10px] bg-amber-50/80 border border-amber-200">
                <span className="font-label text-[12px] font-semibold text-amber-900">Admin Password Required to Save</span>
                <input
                  type="password"
                  required
                  value={form.authPassword}
                  onChange={(e) => setForm({ ...form, authPassword: e.target.value })}
                  placeholder="Enter your admin password"
                  className={`mt-1 ${inputCls}`}
                />
              </label>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 min-h-[38px] px-5 rounded-[8px] bg-gradient-to-b from-[#2A2A2E] to-[#111113] border border-[#09090B] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_1px_2px_rgba(0,0,0,0.22)] hover:brightness-110 active:scale-[0.98] disabled:opacity-60 transition-all duration-150"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">save</span>
                <span className="font-body text-[13px] font-semibold">{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </GlowCard>
      </main>
    </div>
  );
}
