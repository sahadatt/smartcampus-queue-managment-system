import { useEffect, useState } from 'react';
import { api } from '../api.js';
import AnimatedModal from './AnimatedModal.jsx';

export function getInitials(name) {
  return (
    String(name || '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || 'AD'
  );
}

function resolveAvatarSrc(admin, width = 32) {
  const v = admin?.avatarVariants;
  if (v && (v.small || v.medium || v.large)) {
    if (width <= 64) return v.small || v.medium || v.large || admin?.avatar || '';
    if (width <= 192) return v.medium || v.large || v.small || admin?.avatar || '';
    return v.large || v.medium || v.small || admin?.avatar || '';
  }
  return admin?.avatar || '';
}

function buildAvatarSrcSet(admin) {
  const v = admin?.avatarVariants;
  if (!v) return undefined;
  const parts = [];
  if (v.small) parts.push(`${v.small} 64w`);
  if (v.medium) parts.push(`${v.medium} 192w`);
  if (v.large) parts.push(`${v.large} 512w`);
  return parts.length > 0 ? parts.join(', ') : undefined;
}

export function AdminAvatar({ admin, sizeClass = 'w-8 h-8 text-[11px]', width = 32, height = 32, lazy = false }) {
  const avatarSrc = resolveAvatarSrc(admin, width);
  const avatarSrcSet = buildAvatarSrcSet(admin);
  const hasPhoto = Boolean(avatarSrc);
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 font-headline font-bold select-none ${
        hasPhoto ? 'bg-slate-100 ring-1 ring-slate-200/90' : 'bg-[#2563EB] text-white'
      } ${sizeClass}`}
    >
      {hasPhoto ? (
        <img
          src={avatarSrc}
          srcSet={avatarSrcSet}
          sizes={`${width}px`}
          alt={admin?.name || 'Admin'}
          width={width}
          height={height}
          loading={lazy ? 'lazy' : 'eager'}
          decoding="async"
          className="w-full h-full object-cover scale-[1.04]"
        />
      ) : (
        getInitials(admin?.name)
      )}
    </span>
  );
}

function renderSquareWebp(img, size, quality = 0.85) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const side = Math.min(img.width, img.height);
  const sx = (img.width - side) / 2;
  const sy = (img.height - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
  const webp = canvas.toDataURL('image/webp', quality);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality);
}

function generateResponsiveWebpAvatars(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve({ small: src, medium: src, large: src });
      img.onload = () => {
        try {
          resolve({
            small: renderSquareWebp(img, 64, 0.84) || src,
            medium: renderSquareWebp(img, 192, 0.86) || src,
            large: renderSquareWebp(img, 512, 0.86) || src
          });
        } catch {
          resolve({ small: src, medium: src, large: src });
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function formatTime12h(hhmm) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return '';
  let h = Number(match[1]);
  const m = match[2];
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${suffix}`;
}

const INPUT_CLS =
  'min-h-[40px] w-full px-3 rounded-[8px] border border-slate-200 dark:border-slate-700 bg-[#FAFAFA] dark:bg-[#0F172A] focus:bg-white dark:focus:bg-[#0F172A] text-[13.5px] text-[#09090B] dark:text-slate-100 placeholder:text-[#71717A] dark:placeholder:text-slate-500 focus:border-[#2563EB] dark:focus:border-blue-500 focus:outline-none transition-colors';

export function AdminEditProfileModal({ open, admin, onClose, onSaved, onNotify }) {
  const [mode, setMode] = useState('edit');
  const [form, setForm] = useState({
    name: admin?.name || '',
    email: admin?.email || '',
    avatar: admin?.avatar || '',
    avatarVariants: admin?.avatarVariants || null,
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    authPassword: ''
  });
  const [needsAuth, setNeedsAuth] = useState(false);
  const [showPwds, setShowPwds] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Forgot / Reset password flow state
  const [resetEmail, setResetEmail] = useState(admin?.email || '');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPwd, setResetNewPwd] = useState('');
  const [resetConfirmPwd, setResetConfirmPwd] = useState('');
  const [codeSentInfo, setCodeSentInfo] = useState(null);

  useEffect(() => {
    if (!open) return;
    setMode('edit');
    setForm({
      name: admin?.name || '',
      email: admin?.email || '',
      avatar: admin?.avatar || '',
      avatarVariants: admin?.avatarVariants || null,
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
      authPassword: ''
    });
    setNeedsAuth(false);
    setShowPwds(false);
    setError('');
    setResetEmail(admin?.email || '');
    setResetCode('');
    setResetNewPwd('');
    setResetConfirmPwd('');
    setCodeSentInfo(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    try {
      const variants = await generateResponsiveWebpAvatars(file);
      setError('');
      setForm((prev) => ({
        ...prev,
        avatar: variants.medium,
        avatarVariants: variants
      }));
    } catch (err) {
      setError(err.message || 'Could not process image.');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    const cleanEmail = form.email.trim();
    if (cleanName.length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    const wantsPasswordChange = Boolean(form.currentPassword || form.newPassword || form.confirmPassword);
    if (wantsPasswordChange) {
      if (!form.currentPassword) {
        setError('Please enter your current password.');
        return;
      }
      if (form.newPassword.length < 6) {
        setError('New password must be at least 6 characters.');
        return;
      }
      if (form.newPassword !== form.confirmPassword) {
        setError('New password and confirmation do not match.');
        return;
      }
    }

    if (needsAuth && !form.authPassword && !form.currentPassword) {
      setError('Please enter your admin password to authorize this update.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const adminPayload = {
        name: cleanName,
        email: cleanEmail,
        avatar: form.avatar || '',
        avatarVariants: form.avatar
          ? (form.avatarVariants || { small: form.avatar, medium: form.avatar, large: form.avatar })
          : { small: '', medium: '', large: '' }
      };
      if (wantsPasswordChange) {
        adminPayload.currentPassword = form.currentPassword;
        adminPayload.newPassword = form.newPassword;
      }
      const updated = await api.updateAdminProfile({
        admin: adminPayload,
        authPassword: form.authPassword || (wantsPasswordChange ? form.currentPassword : '')
      });
      onSaved(updated);
      onNotify?.('success', wantsPasswordChange ? 'Profile and password updated.' : 'Profile updated successfully.');
      onClose();
    } catch (err) {
      if (err.status === 401 && !wantsPasswordChange && !needsAuth) {
        setNeedsAuth(true);
        setError('Please enter your current admin password below to authorize this update.');
      } else {
        setError(err.message || 'Failed to update profile.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRequestCode = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resetEmail.trim())) {
      setError('Please enter a valid registered email address.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await api.forgotPassword(resetEmail.trim());
      setCodeSentInfo(res);
    } catch (err) {
      setError(err.message || 'Failed to send verification code.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    if (resetCode.trim().length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    if (resetNewPwd.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (resetNewPwd !== resetConfirmPwd) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.resetPassword({
        email: resetEmail.trim(),
        code: resetCode.trim(),
        newPassword: resetNewPwd
      });
      onNotify?.('success', 'Password reset successfully. You can now use your new password.');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not reset password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatedModal
      open={open}
      onClose={onClose}
      labelledBy="edit-profile-title"
      panelClassName="bg-white dark:bg-[#111827] rounded-[14px] border border-slate-200 dark:border-slate-800 max-w-lg max-h-[90vh] overflow-y-auto p-5 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.22)] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)] flex flex-col gap-4"
    >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-[8px] bg-[#EFF6FF] dark:bg-blue-500/15 text-[#2563EB] dark:text-blue-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {mode === 'reset' ? 'lock_reset' : 'manage_accounts'}
              </span>
            </span>
            <h2 id="edit-profile-title" className="font-title text-[16px] font-bold text-[#0F172A] dark:text-slate-100">
              {mode === 'reset' ? 'Reset Password' : 'Edit Profile'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close edit profile modal"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-[#0F172A] dark:text-slate-100 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {mode === 'edit' ? (
          <form onSubmit={handleSaveEdit} noValidate className="flex flex-col gap-3.5">
            <div className="flex items-center gap-3.5 p-3 rounded-[10px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800">
              <AdminAvatar admin={form} sizeClass="w-14 h-14 text-[17px]" width={56} height={56} lazy />
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 font-body text-[12.5px] font-semibold text-[#0F172A] dark:text-slate-100 cursor-pointer transition-colors">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">photo_camera</span>
                    <span>{form.avatar ? 'Change Photo' : 'Upload Photo'}</span>
                    <input type="file" accept="image/*" onChange={handlePhotoChange} className="sr-only" />
                  </label>
                  {form.avatar && (
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, avatar: '', avatarVariants: null }))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] font-body text-[12px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                      <span>Remove</span>
                    </button>
                  )}
                </div>
                <p className="font-body text-[11px] text-[#64748B] dark:text-slate-400">Upload, change, or remove your profile avatar.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">Full Name</span>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  className={INPUT_CLS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">Email Address</span>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                  className={INPUT_CLS}
                />
              </label>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-3">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#64748B] dark:text-slate-400" aria-hidden="true">lock</span>
                <span className="font-title text-[13px] font-semibold text-[#0F172A] dark:text-slate-100">Change Password</span>
                <span className="font-body text-[11px] text-[#71717A] dark:text-slate-400">(optional)</span>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="edit-current-password" className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">
                    Current Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(form.email || admin?.email || '');
                      setCodeSentInfo(null);
                      setResetCode('');
                      setResetNewPwd('');
                      setResetConfirmPwd('');
                      setError('');
                      setMode('reset');
                    }}
                    className="font-body text-[12px] font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
                  >
                    Forgot / Reset password?
                  </button>
                </div>
                <div className="relative flex items-center">
                  <input
                    id="edit-current-password"
                    type={showPwds ? 'text' : 'password'}
                    placeholder="Enter current password"
                    value={form.currentPassword}
                    onChange={(e) => setForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
                    className={`${INPUT_CLS} pr-10`}
                  />
                  <button
                    type="button"
                    aria-label={showPwds ? 'Hide passwords' : 'Show passwords'}
                    onClick={() => setShowPwds((v) => !v)}
                    className="absolute right-2 w-7 h-7 rounded flex items-center justify-center text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200"
                  >
                    <span className="material-symbols-outlined text-[18px]">{showPwds ? 'visibility_off' : 'visibility'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">New Password</span>
                  <div className="relative flex items-center">
                    <input
                      type={showPwds ? 'text' : 'password'}
                      placeholder="Min. 6 characters"
                      value={form.newPassword}
                      onChange={(e) => setForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                      className={`${INPUT_CLS} pr-10`}
                    />
                    <button
                      type="button"
                      aria-label={showPwds ? 'Hide passwords' : 'Show passwords'}
                      onClick={() => setShowPwds((v) => !v)}
                      className="absolute right-2 w-7 h-7 rounded flex items-center justify-center text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200"
                    >
                      <span className="material-symbols-outlined text-[18px]">{showPwds ? 'visibility_off' : 'visibility'}</span>
                    </button>
                  </div>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">Confirm New Password</span>
                  <div className="relative flex items-center">
                    <input
                      type={showPwds ? 'text' : 'password'}
                      placeholder="Re-enter new password"
                      value={form.confirmPassword}
                      onChange={(e) => setForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                      className={`${INPUT_CLS} pr-10`}
                    />
                    <button
                      type="button"
                      aria-label={showPwds ? 'Hide passwords' : 'Show passwords'}
                      onClick={() => setShowPwds((v) => !v)}
                      className="absolute right-2 w-7 h-7 rounded flex items-center justify-center text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200"
                    >
                      <span className="material-symbols-outlined text-[18px]">{showPwds ? 'visibility_off' : 'visibility'}</span>
                    </button>
                  </div>
                </label>
              </div>
            </div>

            {needsAuth && (
              <label className="p-3 rounded-[10px] bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-amber-900 dark:text-amber-300">
                  Admin Authorization Password Required
                </span>
                <input
                  type="password"
                  required
                  placeholder="Enter admin password to save changes"
                  value={form.authPassword}
                  onChange={(e) => setForm((prev) => ({ ...prev, authPassword: e.target.value }))}
                  className="min-h-[38px] px-3 rounded-[8px] border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-[#0F172A] text-[13px] text-[#09090B] dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
                />
              </label>
            )}

            {error && (
              <p role="alert" className="rounded-[8px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3 py-2 font-body text-[12.5px] font-medium text-rose-700 dark:text-rose-300">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-4 rounded-[8px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-100 font-body text-[13px] font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[38px] px-4 rounded-[8px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-body text-[13px] font-semibold disabled:opacity-60 transition-colors"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleConfirmReset} noValidate className="flex flex-col gap-3.5">
            <button
              type="button"
              onClick={() => {
                setError('');
                setMode('edit');
              }}
              className="self-start inline-flex items-center gap-1 font-body text-[12.5px] font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
              <span>Back to Edit Profile</span>
            </button>

            <p className="font-body text-[12.5px] text-[#64748B] dark:text-slate-400">
              Verify your registered email address with a 6-digit verification code to set a new password.
            </p>

            <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
              <label className="flex-1 flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">Registered Email</span>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className={INPUT_CLS}
                />
              </label>
              <button
                type="button"
                disabled={saving}
                onClick={handleRequestCode}
                className="min-h-[40px] px-3.5 rounded-[8px] bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white font-body text-[12.5px] font-semibold shrink-0 disabled:opacity-60 transition-colors"
              >
                {codeSentInfo ? 'Resend Code' : 'Send Verification Code'}
              </button>
            </div>

            {codeSentInfo && (
              <div role="status" className="rounded-[10px] bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 px-3.5 py-2.5 text-[12.5px] text-[#1E3A8A] dark:text-blue-200">
                <p className="font-medium">
                  Verification code sent to <span className="font-semibold">{codeSentInfo.maskedEmail}</span>.
                </p>
                {codeSentInfo.verificationCode && (
                  <p className="mt-1 font-mono text-[12px]">
                    Verification code: <strong className="select-all">{codeSentInfo.verificationCode}</strong>
                  </p>
                )}
              </div>
            )}

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">6-Digit Verification Code</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 6-digit code"
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={`font-mono tracking-[0.2em] ${INPUT_CLS}`}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">New Password</span>
                <input
                  type="password"
                  placeholder="Min. 6 characters"
                  value={resetNewPwd}
                  onChange={(e) => setResetNewPwd(e.target.value)}
                  className={INPUT_CLS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">Confirm New Password</span>
                <input
                  type="password"
                  placeholder="Re-enter new password"
                  value={resetConfirmPwd}
                  onChange={(e) => setResetConfirmPwd(e.target.value)}
                  className={INPUT_CLS}
                />
              </label>
            </div>

            {error && (
              <p role="alert" className="rounded-[8px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3 py-2 font-body text-[12.5px] font-medium text-rose-700 dark:text-rose-300">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-4 rounded-[8px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-100 font-body text-[13px] font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[38px] px-4 rounded-[8px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-body text-[13px] font-semibold disabled:opacity-60 transition-colors"
              >
                {saving ? 'Resetting...' : 'Verify & Reset Password'}
              </button>
            </div>
          </form>
        )}
    </AnimatedModal>
  );
}

export function CounterSettingsModal({ open, counter, collegeName, onClose, onSaved, onNotify }) {
  const resolveCollegeValue = (raw) => (!raw || raw === 'Enter College Name' ? '' : raw);
  const splitServiceTime = (rawSec) => {
    const sec = Math.max(1, Number(rawSec || 300));
    if (sec % 60 === 0) return { value: String(sec / 60), unit: 'minutes' };
    return { value: String(sec), unit: 'seconds' };
  };
  const initService = splitServiceTime(counter?.avgServiceSeconds);
  const [form, setForm] = useState({
    collegeName: resolveCollegeValue(collegeName || counter?.collegeName),
    location: counter?.location || 'Main Building',
    department: counter?.department || '',
    name: counter?.name || 'Main Counter',
    number: counter?.number || '01',
    openTime: counter?.openTime || '09:00',
    closeTime: counter?.closeTime || '',
    serviceTimeValue: initService.value,
    serviceTimeUnit: initService.unit,
    autoStart: counter?.openTime ? Boolean(counter?.autoStart) : true,
    authPassword: ''
  });
  const [needsAuth, setNeedsAuth] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const svc = splitServiceTime(counter?.avgServiceSeconds);
    setForm({
      collegeName: resolveCollegeValue(collegeName || counter?.collegeName),
      location: counter?.location || 'Main Building',
      department: counter?.department || '',
      name: counter?.name || 'Main Counter',
      number: counter?.number || '01',
      openTime: counter?.openTime || '09:00',
      closeTime: counter?.closeTime || '',
      serviceTimeValue: svc.value,
      serviceTimeUnit: svc.unit,
      autoStart: counter?.openTime ? Boolean(counter?.autoStart) : true,
      authPassword: ''
    });
    setNeedsAuth(false);
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.collegeName.trim().length < 2) {
      setError('Please enter a valid College Name.');
      return;
    }
    if (form.location.trim().length < 2) {
      setError('Please enter Counter Location.');
      return;
    }
    if (form.number.trim().length < 1 || form.name.trim().length < 2) {
      setError('Please enter Counter Number and Counter Name.');
      return;
    }
    if ((form.openTime || form.closeTime) && (!form.openTime || !form.closeTime || form.closeTime <= form.openTime)) {
      setError('Closing Time must be later than Opening Time.');
      return;
    }
    const svcNum = Number(form.serviceTimeValue);
    if (!Number.isFinite(svcNum) || svcNum <= 0) {
      setError('Average Service Time Per Student must be greater than zero.');
      return;
    }
    const avgServiceSeconds = Math.round(
      form.serviceTimeUnit === 'minutes' ? svcNum * 60 : svcNum
    );
    if (avgServiceSeconds <= 0) {
      setError('Average Service Time Per Student must be greater than zero.');
      return;
    }
    if (needsAuth && !form.authPassword) {
      setError('Please enter your admin password to authorize saving settings.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const updated = await api.updateAdminProfile({
        counter: {
          collegeName: form.collegeName.trim(),
          location: form.location.trim(),
          department: form.department.trim(),
          name: form.name.trim(),
          number: form.number.trim(),
          openTime: form.openTime,
          closeTime: form.closeTime,
          avgServiceSeconds,
          autoStart: form.autoStart
        },
        authPassword: form.authPassword || ''
      });
      onSaved(updated);
      onNotify?.('success', 'College & counter settings saved successfully.');
      onClose();
    } catch (err) {
      if (err.status === 401 && !needsAuth) {
        setNeedsAuth(true);
        setError('Please enter your admin password below to authorize saving settings.');
      } else {
        setError(err.message || 'Failed to save counter settings.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatedModal
      open={open}
      onClose={onClose}
      labelledBy="counter-settings-title"
      panelClassName="bg-white dark:bg-[#111827] rounded-[14px] border border-slate-200 dark:border-slate-800 max-w-xl max-h-[90vh] overflow-y-auto p-5 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.22)] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)] flex flex-col gap-4"
    >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-[8px] bg-[#EFF6FF] dark:bg-blue-500/15 text-[#2563EB] dark:text-blue-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">settings</span>
            </span>
            <div>
              <h2 id="counter-settings-title" className="font-title text-[16px] font-bold text-[#0F172A] dark:text-slate-100">
                Counter &amp; College Settings
              </h2>
              <p className="font-body text-[11.5px] text-[#64748B] dark:text-slate-400">
                Manage college details, assigned counter metadata, operating hours, and wait timing.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close settings modal"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-[#0F172A] dark:text-slate-100 transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          {/* College Information */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-[#0F172A] dark:text-slate-100">
              <span className="material-symbols-outlined text-[16px] text-[#2563EB] dark:text-blue-400" aria-hidden="true">school</span>
              <h3 className="font-title text-[13px] font-bold uppercase tracking-wider text-[#475569] dark:text-slate-300">
                College Information
              </h3>
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">College Name</span>
              <input
                type="text"
                required
                placeholder="Enter college name"
                value={form.collegeName}
                onChange={(e) => setForm((prev) => ({ ...prev, collegeName: e.target.value }))}
                className={INPUT_CLS}
              />
            </label>
          </section>

          {/* Counter Information */}
          <section className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#2563EB] dark:text-blue-400" aria-hidden="true">storefront</span>
              <h3 className="font-title text-[13px] font-bold uppercase tracking-wider text-[#475569] dark:text-slate-300">
                Counter Information
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">Counter Number</span>
                <input
                  type="text"
                  required
                  placeholder="Enter counter number (e.g. 01)"
                  value={form.number}
                  onChange={(e) => setForm((prev) => ({ ...prev, number: e.target.value }))}
                  className={INPUT_CLS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">Counter Name</span>
                <input
                  type="text"
                  required
                  placeholder="Enter counter name"
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  className={INPUT_CLS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">Counter Location (Building / Block)</span>
                <input
                  type="text"
                  required
                  placeholder="Enter counter location"
                  value={form.location}
                  onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
                  className={INPUT_CLS}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">Department</span>
                <select
                  value={form.department}
                  onChange={(e) => setForm((prev) => ({ ...prev, department: e.target.value }))}
                  className={INPUT_CLS}
                >
                  <option value="">Select department</option>
                  {form.department &&
                    ![
                      'Computer Application',
                      'Computer Engineering',
                      'Information Technology',
                      'Mechanical Engineering',
                      'Civil Engineering',
                      'Electrical Engineering',
                      'Management & Commerce',
                      'Accounts & Student Finance',
                      'Examination Cell',
                      'Scholarship Desk'
                    ].includes(form.department) && (
                      <option value={form.department}>{form.department}</option>
                    )}
                  <option value="Computer Application">Computer Application</option>
                  <option value="Computer Engineering">Computer Engineering</option>
                  <option value="Information Technology">Information Technology</option>
                  <option value="Mechanical Engineering">Mechanical Engineering</option>
                  <option value="Civil Engineering">Civil Engineering</option>
                  <option value="Electrical Engineering">Electrical Engineering</option>
                  <option value="Management & Commerce">Management &amp; Commerce</option>
                  <option value="Accounts & Student Finance">Accounts &amp; Student Finance</option>
                  <option value="Examination Cell">Examination Cell</option>
                  <option value="Scholarship Desk">Scholarship Desk</option>
                </select>
              </label>
            </div>
          </section>

          {/* Operating Time */}
          <section className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#2563EB] dark:text-blue-400" aria-hidden="true">schedule</span>
                <h3 className="font-title text-[13px] font-bold uppercase tracking-wider text-[#475569] dark:text-slate-300">
                  Operating Time
                </h3>
              </div>
              {form.openTime && form.closeTime && form.closeTime > form.openTime && (
                <span className="font-mono text-[11.5px] text-[#475569] dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full">
                  {formatTime12h(form.openTime)} – {formatTime12h(form.closeTime)}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">Opening Time</span>
                <input
                  type="time"
                  required
                  value={form.openTime}
                  onChange={(e) => setForm((prev) => ({ ...prev, openTime: e.target.value }))}
                  className={`font-mono ${INPUT_CLS}`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">Closing Time</span>
                <input
                  type="time"
                  required
                  value={form.closeTime}
                  onChange={(e) => setForm((prev) => ({ ...prev, closeTime: e.target.value }))}
                  className={`font-mono ${INPUT_CLS}`}
                />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1.5 font-label text-[12px] font-medium text-[#52525B] dark:text-slate-300">
                <span className="material-symbols-outlined text-[15px] text-[#2563EB] dark:text-blue-400" aria-hidden="true">schedule</span>
                <span>Average Service Time Per Student</span>
              </span>
              <div className="grid grid-cols-[1fr_140px] gap-2.5">
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  placeholder="e.g. 5"
                  value={form.serviceTimeValue}
                  onChange={(e) => setForm((prev) => ({ ...prev, serviceTimeValue: e.target.value }))}
                  className={`font-mono tabular-nums ${INPUT_CLS}`}
                />
                <select
                  value={form.serviceTimeUnit}
                  onChange={(e) => setForm((prev) => ({ ...prev, serviceTimeUnit: e.target.value }))}
                  aria-label="Service time unit"
                  className={INPUT_CLS}
                >
                  <option value="minutes">Minutes</option>
                  <option value="seconds">Seconds</option>
                </select>
              </div>
            </label>
            <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[10px] border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0F172A] cursor-pointer">
              <div>
                <p className="font-title text-[12.5px] font-semibold text-[#0F172A] dark:text-slate-100">Automatic Start</p>
                <p className="font-body text-[11px] text-[#64748B] dark:text-slate-400">
                  Automatically open the counter at the scheduled opening time.
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.autoStart}
                onChange={(e) => setForm((prev) => ({ ...prev, autoStart: e.target.checked }))}
                className="w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/30"
              />
            </label>
          </section>

          {needsAuth && (
            <label className="p-3 rounded-[10px] bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-amber-900 dark:text-amber-300">
                Admin Authorization Password Required
              </span>
              <input
                type="password"
                required
                placeholder="Enter admin password to authorize settings update"
                value={form.authPassword}
                onChange={(e) => setForm((prev) => ({ ...prev, authPassword: e.target.value }))}
                className="min-h-[38px] px-3 rounded-[8px] border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-[#0F172A] text-[13px] text-[#09090B] dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
              />
            </label>
          )}

          {error && (
            <p role="alert" className="rounded-[8px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3 py-2 font-body text-[12.5px] font-medium text-rose-700 dark:text-rose-300">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 rounded-[8px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-100 font-body text-[13px] font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-[8px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-body text-[13px] font-semibold disabled:opacity-60 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">save</span>
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
    </AnimatedModal>
  );
}

export function LogoutConfirmModal({ open, onCancel, onConfirm }) {
  return (
    <AnimatedModal
      open={open}
      onClose={onCancel}
      labelledBy="logout-confirm-title"
      panelClassName="bg-white dark:bg-[#111827] rounded-[14px] border border-slate-200 dark:border-slate-800 max-w-sm p-5 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.22)] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)] flex flex-col gap-3.5"
    >
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">logout</span>
          </span>
          <div>
            <h2 id="logout-confirm-title" className="font-title text-[16px] font-bold text-[#0F172A] dark:text-slate-100">
              Sign out?
            </h2>
            <p className="mt-1 font-body text-[13px] text-[#64748B] dark:text-slate-400">
              Are you sure you want to sign out of the SmartCampus Admin Console?
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[38px] px-4 rounded-[8px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-100 font-body text-[13px] font-semibold transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[38px] px-4 rounded-[8px] bg-rose-600 hover:bg-rose-700 text-white font-body text-[13px] font-semibold transition-colors"
          >
            Sign Out
          </button>
        </div>
    </AnimatedModal>
  );
}
