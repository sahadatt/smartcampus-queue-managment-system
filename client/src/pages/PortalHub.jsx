import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';

export default function PortalHub() {
  const [collegeName, setCollegeName] = useState('');

  useEffect(() => {
    api
      .getState()
      .then((data) => {
        const raw = data?.collegeName || data?.counter?.collegeName || '';
        setCollegeName(raw && raw !== 'Enter College Name' ? raw : '');
      })
      .catch(() => {});
  }, []);

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant/60 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-navy text-on-navy flex items-center justify-center">
              <span className="material-symbols-outlined text-[22px]">school</span>
            </div>
            <div>
              <h1 className="font-headline text-title-lg text-navy leading-tight">SmartCampus Queue Management</h1>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {collegeName || 'College details not configured'}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-status-green-container text-on-status-green-container font-label text-label-sm">
            <span className="w-2 h-2 rounded-full bg-status-green"></span>
            System Online
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 flex flex-col gap-8">
        <section className="bg-gradient-to-r from-navy to-royal text-on-navy rounded-xl p-8 shadow-sm">
          <p className="font-label text-label-sm uppercase tracking-wider text-white/80 mb-2">SmartCampus Portal</p>
          <h2 className="font-headline text-headline-lg mb-2">Fees &amp; Student Services Queue</h2>
          <p className="font-body text-body-md text-white/85 max-w-2xl">
            Join the live queue from your phone to receive an instant digital token, or open the Admin Counter Console to manage active tokens in real time.
          </p>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-xl p-6 flex flex-col gap-4 shadow-[0_4px_20px_-2px_rgba(15,41,92,0.06)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-light-surface-container-low text-royal flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]">confirmation_number</span>
              </div>
              <div>
                <h3 className="font-headline text-title-lg text-navy">Student Portal</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">Mobile-first queue registration &amp; live token pass</p>
              </div>
            </div>
            <div className="flex flex-col gap-2.5 mt-1">
              <Link to="/join" className="flex items-center justify-between px-4 py-3 rounded-lg bg-light-primary text-light-on-primary hover:bg-royal transition-colors duration-state-change">
                <span className="flex items-center gap-2.5 font-label text-label-lg">
                  <span className="material-symbols-outlined text-[18px]">add_circle</span>
                  Join Fees Queue
                </span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </Link>
              <Link to="/token" className="flex items-center justify-between px-4 py-3 rounded-lg bg-light-surface-container-low text-navy hover:bg-light-surface-container transition-colors duration-state-change">
                <span className="flex items-center gap-2.5 font-label text-label-lg">
                  <span className="material-symbols-outlined text-[18px]">qr_code_2</span>
                  View Digital Token
                </span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </Link>
            </div>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-xl p-6 flex flex-col gap-4 shadow-[0_4px_20px_-2px_rgba(15,41,92,0.06)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-light-surface-container-low text-navy flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]">admin_panel_settings</span>
              </div>
              <div>
                <h3 className="font-headline text-title-lg text-navy">Admin &amp; Counter Console</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">Staff authentication, live queue control &amp; profile</p>
              </div>
            </div>
            <div className="flex flex-col gap-2.5 mt-1">
              <Link to="/admin/login" className="flex items-center justify-between px-4 py-3 rounded-lg bg-navy text-on-navy hover:opacity-95 transition-opacity duration-state-change">
                <span className="flex items-center gap-2.5 font-label text-label-lg">
                  <span className="material-symbols-outlined text-[18px]">login</span>
                  Admin Login
                </span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </Link>
              <Link to="/admin/dashboard" className="flex items-center justify-between px-4 py-3 rounded-lg bg-light-surface-container-low text-navy hover:bg-light-surface-container transition-colors duration-state-change">
                <span className="flex items-center gap-2.5 font-label text-label-lg">
                  <span className="material-symbols-outlined text-[18px]">dashboard</span>
                  Counter Console Dashboard
                </span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </Link>
              <Link to="/admin/profile" className="flex items-center justify-between px-4 py-3 rounded-lg bg-light-surface-container-low text-navy hover:bg-light-surface-container transition-colors duration-state-change">
                <span className="flex items-center gap-2.5 font-label text-label-lg">
                  <span className="material-symbols-outlined text-[18px]">person</span>
                  Admin Profile
                </span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
