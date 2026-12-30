import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';

export default function AdminLogin() {
  const navigate = useNavigate();
  const [isRegister, setIsRegister] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [forgotShown, setForgotShown] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [errEmail, setErrEmail] = useState(false);
  const [errPwd, setErrPwd] = useState(false);
  const [errConfirmPwd, setErrConfirmPwd] = useState(false);
  const [errName, setErrName] = useState(false);
  const [authError, setAuthError] = useState('');
  const [retryAfterSec, setRetryAfterSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (retryAfterSec <= 0) return undefined;
    const timer = setInterval(() => {
      setRetryAfterSec((prev) => {
        if (prev <= 1) {
          setAuthError('');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [retryAfterSec > 0]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const badName = isRegister && name.trim().length < 2;
    const badEmail = !email.trim().includes('@');
    const badPwd = password.length < 6;
    const badConfirmPwd = isRegister && confirmPassword !== password;
    setErrName(badName);
    setErrEmail(badEmail);
    setErrPwd(badPwd);
    setErrConfirmPwd(badConfirmPwd);
    setAuthError('');
    if (badName || badEmail || badPwd || badConfirmPwd) return;

    try {
      setSubmitting(true);
      await api.adminLogin({
        email: email.trim(),
        password,
        name: name.trim(),
        isRegister,
        rememberMe
      });
      navigate('/admin/dashboard');
    } catch (err) {
      if (err?.status === 429 && err?.retryAfterSeconds > 0) {
        setRetryAfterSec(err.retryAfterSeconds);
        setAuthError('');
      } else if (err?.status === 401 && err?.remainingAttempts !== null && !isRegister) {
        const left = err.remainingAttempts;
        const limit = err.rateLimit || 5;
        setAuthError(
          `Invalid email or password. ${left} ${left === 1 ? 'chance' : 'chances'} left out of ${limit}.`
        );
      } else {
        setAuthError(err.message || 'Authentication failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-light-surface px-gutter-md py-gutter-lg">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-gutter-sm">
          <div className="w-10 h-10 rounded-md bg-navy text-on-navy flex items-center justify-center shadow-sm">
            <span className="material-symbols-outlined text-[22px]">school</span>
          </div>
          <div>
            <p className="font-title text-title-md text-navy leading-tight">SmartCampus</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">College Administration Portal</p>
          </div>
        </div>
      </header>

      <main className="max-w-md w-full mx-auto my-auto py-gutter-lg">
        <section className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-xl p-gutter-xl shadow-[0_4px_20px_-2px_rgba(15,41,92,0.08)] flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-md text-royal uppercase tracking-wider">College Administration</span>
            <h1 className="font-headline text-headline-lg text-navy">
              {isRegister ? 'Register Counter Admin' : 'Admin Sign In'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {isRegister
                ? 'Create an administrator account for your assigned fees counter.'
                : 'Sign in to manage fees counter queues and student tokens.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
            {isRegister && (
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-navy">Full Name</span>
                <input
                  type="text"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-royal focus:ring-2 focus:ring-royal/20 focus:outline-none"
                />
                {errName && (
                  <span role="alert" className="font-body text-body-sm text-status-red">
                    Please enter your full name (at least 2 characters).
                  </span>
                )}
              </label>
            )}

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-navy">Email or Username</span>
              <div className="relative flex items-center">
                <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 pointer-events-none">mail</span>
                <input
                  type="text"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-royal focus:ring-2 focus:ring-royal/20 focus:outline-none"
                />
              </div>
              {errEmail && (
                <span role="alert" className="font-body text-body-sm text-status-red">
                  Please enter your administration email or username.
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-navy">Password</span>
                <button
                  type="button"
                  onClick={() => setForgotShown(true)}
                  className="font-label text-label-sm text-royal hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative flex items-center">
                <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 pointer-events-none">lock</span>
                <input
                  type={showPwd ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-royal focus:ring-2 focus:ring-royal/20 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPwd(!showPwd)}
                  className="absolute right-2 w-8 h-8 rounded flex items-center justify-center text-light-on-surface-variant hover:text-navy"
                >
                  <span className="material-symbols-outlined text-[20px]">{showPwd ? 'visibility_off' : 'visibility'}</span>
                </button>
              </div>
              {errPwd && (
                <span role="alert" className="font-body text-body-sm text-status-red">
                  Password must be at least 6 characters.
                </span>
              )}
            </label>

            {isRegister && (
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-navy">Confirm Password</span>
                <div className="relative flex items-center">
                  <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 pointer-events-none">lock</span>
                  <input
                    type={showConfirmPwd ? 'text' : 'password'}
                    placeholder="Confirm your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-royal focus:ring-2 focus:ring-royal/20 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showConfirmPwd ? 'Hide confirm password' : 'Show confirm password'}
                    onClick={() => setShowConfirmPwd((s) => !s)}
                    className="absolute right-2 w-8 h-8 rounded flex items-center justify-center text-light-on-surface-variant hover:text-navy"
                  >
                    <span className="material-symbols-outlined text-[20px]">{showConfirmPwd ? 'visibility_off' : 'visibility'}</span>
                  </button>
                </div>
                {errConfirmPwd && (
                  <span role="alert" className="font-body text-body-sm text-status-red">
                    Passwords do not match.
                  </span>
                )}
              </label>
            )}

            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none w-fit">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-light-outline-variant text-royal focus:ring-royal/30"
              />
              <span className="font-body text-body-sm text-navy">Remember me</span>
            </label>

            {(retryAfterSec > 0 || authError) && (
              <div role="alert" className="rounded-md bg-status-red-container text-on-status-red-container px-3.5 py-2.5 font-body text-body-sm tabular-nums">
                {retryAfterSec > 0
                  ? `Too many login attempts. Retry after ${retryAfterSec}s.`
                  : authError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || retryAfterSec > 0}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary shadow-sm hover:bg-royal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2 transition-colors duration-state-change mt-1 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">login</span>
              <span className="font-label text-label-lg">
                {isRegister ? 'Create Admin Account' : 'Sign In'}
              </span>
            </button>
          </form>

          {forgotShown && (
            <div role="status" className="rounded-md bg-status-blue-container text-on-status-blue-container px-3.5 py-2.5 font-body text-body-sm">
              Password reset instructions have been sent to your registered college email.
            </div>
          )}

          <div className="pt-gutter-sm border-t border-light-outline-variant/50 flex items-center justify-center gap-1.5">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {isRegister ? 'Already registered?' : 'New counter administrator?'}
            </span>
            <button
              type="button"
              onClick={() => {
                const next = !isRegister;
                setIsRegister(next);
                setAuthError('');
                setErrName(false);
                setErrEmail(false);
                setErrPwd(false);
                setErrConfirmPwd(false);
                if (next) {
                  setName('');
                  setEmail('');
                  setPassword('');
                  setConfirmPassword('');
                }
              }}
              className="font-label text-label-md text-royal hover:underline"
            >
              {isRegister ? 'Sign in' : 'Register account'}
            </button>
          </div>
        </section>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center">
        <p className="font-body text-body-sm text-light-on-surface-variant">
          SmartCampus Queue Management System
        </p>
      </footer>
    </div>
  );
}
