import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';

export default function StudentJoinQueue() {
  const navigate = useNavigate();
  const [state, setState] = useState(null);
  const [form, setForm] = useState({
    name: '',
    enrollment: '',
    mobile: '',
    dept: '',
    year: '',
    purpose: ''
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const loadState = async () => {
    try {
      const data = await api.getState();
      setState(data);
    } catch {
      // ignore transient error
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

  const counterStatus = state?.counter?.status || 'active';
  const pauseReason = state?.counter?.pauseReason || '';
  const hours = state?.counter?.hours || 'Mon–Sat • 09:30 AM – 04:30 PM';
  const isDisabled = counterStatus !== 'active';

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
      await api.createToken({
        name: form.name.trim(),
        enrollment: form.enrollment.trim().toUpperCase(),
        mobile: form.mobile.trim(),
        dept: form.dept,
        year: form.year,
        purpose: form.purpose
      });
      navigate('/token');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col bg-light-surface pb-8">
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant/60 px-page-margin py-3 flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <Link
            to="/"
            aria-label="Back to Portal Hub"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low text-navy hover:bg-light-surface-container transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          </Link>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-navy text-on-navy flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">school</span>
            </div>
            <div>
              <p className="font-title text-title-md text-navy leading-tight">SmartCampus</p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {state?.collegeName || "St. Xavier's Institute of Technology"}
              </p>
            </div>
          </div>
        </div>

        {counterStatus === 'paused' ? (
          <span role="status" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-status-orange-container text-on-status-orange-container shrink-0">
            <span className="w-2 h-2 rounded-full bg-status-orange"></span>
            <span className="font-label text-label-sm">
              {pauseReason ? `Paused (${pauseReason})` : 'Paused'}
            </span>
          </span>
        ) : counterStatus === 'closed' ? (
          <span role="status" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-status-red-container text-on-status-red-container shrink-0">
            <span className="w-2 h-2 rounded-full bg-status-red"></span>
            <span className="font-label text-label-sm">Counter Closed</span>
          </span>
        ) : (
          <span role="status" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-status-green-container text-on-status-green-container shrink-0">
            <span className="w-2 h-2 rounded-full bg-status-green"></span>
            <span className="font-label text-label-sm">Active</span>
          </span>
        )}
      </header>

      <main className="flex-1 px-page-margin py-gutter-md flex flex-col gap-gutter-md">
        <section className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-[0_4px_20px_-2px_rgba(15,41,92,0.06)]">
          <h2 className="font-headline text-headline-md text-navy mb-1">Join Fees Queue</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant mb-5">
            Fill in your student details to receive an instant digital token.
          </p>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <div className="relative">
                <input
                  id="join-name"
                  type="text"
                  placeholder=" "
                  disabled={isDisabled}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value.replace(/[^A-Za-z\s]/g, '') })}
                  aria-invalid={errors.name ? 'true' : undefined}
                  className="peer w-full min-h-[50px] px-3.5 pt-3.5 pb-1.5 rounded-xl bg-white border border-light-outline-variant text-body-md text-light-on-surface focus:border-royal focus:ring-2 focus:ring-royal/20 focus:outline-none transition-all duration-200"
                />
                <label
                  htmlFor="join-name"
                  className="pointer-events-none absolute left-3 top-0 -translate-y-1/2 bg-white px-1.5 font-label text-[11px] font-semibold text-royal transition-all duration-200 ease-out peer-placeholder-shown:top-1/2 peer-placeholder-shown:text-body-md peer-placeholder-shown:font-normal peer-placeholder-shown:text-light-outline peer-focus:top-0 peer-focus:text-[11px] peer-focus:font-semibold peer-focus:text-royal"
                >
                  Student Name
                </label>
              </div>
              {errors.name && (
                <span role="alert" className="font-body text-body-sm text-status-red">
                  Please enter your full name using alphabets only (at least 3 letters).
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <div className="relative">
                <input
                  id="join-enrollment"
                  type="text"
                  placeholder=" "
                  disabled={isDisabled}
                  value={form.enrollment}
                  onChange={(e) => setForm({ ...form, enrollment: e.target.value.replace(/[^A-Za-z0-9]/g, '') })}
                  aria-invalid={errors.enrollment ? 'true' : undefined}
                  className="peer w-full min-h-[50px] px-3.5 pt-3.5 pb-1.5 rounded-xl bg-white border border-light-outline-variant font-mono text-mono-md text-light-on-surface uppercase focus:border-royal focus:ring-2 focus:ring-royal/20 focus:outline-none transition-all duration-200"
                />
                <label
                  htmlFor="join-enrollment"
                  className="pointer-events-none absolute left-3 top-0 -translate-y-1/2 bg-white px-1.5 font-label text-[11px] font-semibold text-royal transition-all duration-200 ease-out peer-placeholder-shown:top-1/2 peer-placeholder-shown:text-body-md peer-placeholder-shown:font-normal peer-placeholder-shown:text-light-outline peer-focus:top-0 peer-focus:text-[11px] peer-focus:font-semibold peer-focus:text-royal"
                >
                  Enrollment Number
                </label>
              </div>
              {errors.enrollment && (
                <span role="alert" className="font-body text-body-sm text-status-red">
                  Enter a valid enrollment number (4–20 characters).
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <div className="relative">
                <input
                  id="join-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder=" "
                  disabled={isDisabled}
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                  aria-invalid={errors.mobile ? 'true' : undefined}
                  className="peer w-full min-h-[50px] px-3.5 pt-3.5 pb-1.5 rounded-xl bg-white border border-light-outline-variant text-body-md text-light-on-surface tabular-nums focus:border-royal focus:ring-2 focus:ring-royal/20 focus:outline-none transition-all duration-200"
                />
                <label
                  htmlFor="join-mobile"
                  className="pointer-events-none absolute left-3 top-0 -translate-y-1/2 bg-white px-1.5 font-label text-[11px] font-semibold text-royal transition-all duration-200 ease-out peer-placeholder-shown:top-1/2 peer-placeholder-shown:text-body-md peer-placeholder-shown:font-normal peer-placeholder-shown:text-light-outline peer-focus:top-0 peer-focus:text-[11px] peer-focus:font-semibold peer-focus:text-royal"
                >
                  Mobile Number (10 digits)
                </label>
              </div>
              {errors.mobile && (
                <span role="alert" className="font-body text-body-sm text-status-red">
                  Enter a valid 10-digit mobile number.
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <div className="relative">
                  <select
                    id="join-dept"
                    disabled={isDisabled}
                    value={form.dept}
                    onChange={(e) => setForm({ ...form, dept: e.target.value })}
                    aria-invalid={errors.dept ? 'true' : undefined}
                    className={`peer w-full min-h-[50px] px-3.5 pt-3.5 pb-1.5 rounded-xl bg-white border border-light-outline-variant text-body-md focus:border-royal focus:ring-2 focus:ring-royal/20 focus:outline-none transition-all duration-200 ${
                      form.dept ? 'text-light-on-surface' : 'text-transparent'
                    }`}
                  >
                    <option value="" className="text-light-outline">Select department</option>
                    <option value="MCA" className="text-light-on-surface">MCA (Computer Applications)</option>
                    <option value="B.Tech CSE" className="text-light-on-surface">B.Tech Computer Science</option>
                    <option value="BCA" className="text-light-on-surface">BCA</option>
                    <option value="MBA" className="text-light-on-surface">MBA</option>
                    <option value="BBA" className="text-light-on-surface">BBA</option>
                    <option value="B.Com" className="text-light-on-surface">B.Com</option>
                  </select>
                  <label
                    htmlFor="join-dept"
                    className={`pointer-events-none absolute left-3 -translate-y-1/2 bg-white px-1.5 transition-all duration-200 ease-out peer-focus:top-0 peer-focus:text-[11px] peer-focus:font-semibold peer-focus:text-royal ${
                      form.dept
                        ? 'top-0 font-label text-[11px] font-semibold text-royal'
                        : 'top-1/2 text-body-md font-normal text-light-outline'
                    }`}
                  >
                    Department
                  </label>
                </div>
                {errors.dept && (
                  <span role="alert" className="font-body text-body-sm text-status-red">
                    Please select a department.
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <div className="relative">
                  <select
                    id="join-year"
                    disabled={isDisabled}
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: e.target.value })}
                    aria-invalid={errors.year ? 'true' : undefined}
                    className={`peer w-full min-h-[50px] px-3.5 pt-3.5 pb-1.5 rounded-xl bg-white border border-light-outline-variant text-body-md focus:border-royal focus:ring-2 focus:ring-royal/20 focus:outline-none transition-all duration-200 ${
                      form.year ? 'text-light-on-surface' : 'text-transparent'
                    }`}
                  >
                    <option value="" className="text-light-outline">Select year</option>
                    <option value="First Year" className="text-light-on-surface">First Year</option>
                    <option value="Second Year" className="text-light-on-surface">Second Year</option>
                    <option value="Third Year" className="text-light-on-surface">Third Year</option>
                    <option value="Fourth Year" className="text-light-on-surface">Fourth Year</option>
                  </select>
                  <label
                    htmlFor="join-year"
                    className={`pointer-events-none absolute left-3 -translate-y-1/2 bg-white px-1.5 transition-all duration-200 ease-out peer-focus:top-0 peer-focus:text-[11px] peer-focus:font-semibold peer-focus:text-royal ${
                      form.year
                        ? 'top-0 font-label text-[11px] font-semibold text-royal'
                        : 'top-1/2 text-body-md font-normal text-light-outline'
                    }`}
                  >
                    Academic Year
                  </label>
                </div>
                {errors.year && (
                  <span role="alert" className="font-body text-body-sm text-status-red">
                    Please select academic year.
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <div className="relative">
                <select
                  id="join-purpose"
                  disabled={isDisabled}
                  value={form.purpose}
                  onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  aria-invalid={errors.purpose ? 'true' : undefined}
                  className={`peer w-full min-h-[50px] px-3.5 pt-3.5 pb-1.5 rounded-xl bg-white border border-light-outline-variant text-body-md focus:border-royal focus:ring-2 focus:ring-royal/20 focus:outline-none transition-all duration-200 ${
                    form.purpose ? 'text-light-on-surface' : 'text-transparent'
                  }`}
                >
                  <option value="" className="text-light-outline">Select fee purpose</option>
                  <option value="Semester Tuition Fee" className="text-light-on-surface">Semester Tuition Fee</option>
                  <option value="Exam Form Fee" className="text-light-on-surface">Exam Form Fee</option>
                  <option value="Hostel & Mess Fee" className="text-light-on-surface">Hostel &amp; Mess Fee</option>
                  <option value="Library / Lab Fee" className="text-light-on-surface">Library / Lab Fee</option>
                  <option value="Bonafide / Certificate Fee" className="text-light-on-surface">Bonafide / Certificate Fee</option>
                  <option value="Scholarship / Fee Receipt" className="text-light-on-surface">Scholarship / Fee Receipt</option>
                </select>
                <label
                  htmlFor="join-purpose"
                  className={`pointer-events-none absolute left-3 -translate-y-1/2 bg-white px-1.5 transition-all duration-200 ease-out peer-focus:top-0 peer-focus:text-[11px] peer-focus:font-semibold peer-focus:text-royal ${
                    form.purpose
                      ? 'top-0 font-label text-[11px] font-semibold text-royal'
                      : 'top-1/2 text-body-md font-normal text-light-outline'
                  }`}
                >
                  Purpose of Visit
                </label>
              </div>
              {errors.purpose && (
                <span role="alert" className="font-body text-body-sm text-status-red">
                  Please choose the purpose of your visit.
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={isDisabled || submitting}
              className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary shadow-sm enabled:hover:-translate-y-0.5 enabled:hover:scale-[1.01] enabled:hover:shadow-md enabled:hover:bg-royal enabled:active:translate-y-0 enabled:active:scale-[0.96] enabled:active:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2 transition-all duration-200 ease-out disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed mt-1"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">confirmation_number</span>
              <span className="font-label text-label-lg">
                {counterStatus === 'paused' ? 'Queue Paused' : counterStatus === 'closed' ? 'Counter Closed' : 'Get Token'}
              </span>
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
