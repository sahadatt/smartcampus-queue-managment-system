import { useMemo, useState } from 'react';
import { generateQrMatrix, renderQrPngDataUrl, renderQrSvg } from '../utils/qrCode.js';

const STUDENT_REGISTER_ROUTE = '/join';

function isLocalHostname(hostname) {
  const h = String(hostname || '').toLowerCase();
  return !h || h === 'localhost' || h === '127.0.0.1' || h === '::1';
}

function normalizeBaseUrl(raw) {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) return '';
    const host = parsed.hostname.toLowerCase();
    if (isLocalHostname(host)) return '';
    if (host === 'your-app.vercel.app' || host === 'your-deployed-app.vercel.app') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export default function QrGeneratorPage({ counter, collegeName, onNotify }) {
  const envPublicUrl = normalizeBaseUrl(import.meta.env.VITE_PUBLIC_APP_URL);
  const originPublicUrl =
    typeof window !== 'undefined' && !isLocalHostname(window.location.hostname)
      ? window.location.origin
      : '';

  const [customBaseUrl, setCustomBaseUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const effectiveBaseUrl = envPublicUrl || originPublicUrl || normalizeBaseUrl(customBaseUrl);
  const registrationUrl = effectiveBaseUrl ? `${effectiveBaseUrl}${STUDENT_REGISTER_ROUTE}` : '';
  const isConfigured = Boolean(registrationUrl);

  const displayCollege =
    !collegeName || collegeName === 'Enter College Name'
      ? 'SmartCampus College'
      : collegeName;
  const counterLabel = counter?.number
    ? String(counter.number).toLowerCase().startsWith('counter')
      ? counter.number
      : `Counter ${counter.number}`
    : 'Counter 01';
  const counterName = counter?.name && counter.name !== counterLabel ? counter.name : '';
  const buildingName =
    counter?.location && String(counter.location).trim()
      ? String(counter.location).trim()
      : 'Main Building';

  const qrData = useMemo(() => {
    if (!registrationUrl) return null;
    try {
      const matrix = generateQrMatrix(registrationUrl);
      const svgMarkup = renderQrSvg(matrix, { size: 224, margin: 4, dark: '#0F172A', light: '#FFFFFF' });
      const printSvgMarkup = renderQrSvg(matrix, { size: 350, margin: 4, dark: '#000000', light: '#FFFFFF' });
      return { matrix, svgMarkup, printSvgMarkup };
    } catch (err) {
      return { error: err?.message || 'Unable to generate QR code for this URL.' };
    }
  }, [registrationUrl]);

  const handleDownloadPng = () => {
    if (!qrData?.matrix) return;
    const dataUrl = renderQrPngDataUrl(qrData.matrix, {
      size: 1024,
      margin: 4,
      dark: '#000000',
      light: '#FFFFFF'
    });
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'SmartCampus-Student-Registration-QR.png';
    link.click();
    onNotify?.('success', 'High-resolution PNG QR code downloaded.');
  };

  const handleDownloadSvg = () => {
    if (!qrData?.matrix) return;
    const svg = renderQrSvg(qrData.matrix, {
      size: 1024,
      margin: 4,
      dark: '#000000',
      light: '#FFFFFF'
    });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SmartCampus-Student-Registration-QR.svg';
    link.click();
    URL.revokeObjectURL(url);
    onNotify?.('success', 'SVG QR code downloaded.');
  };

  const handleCopyLink = async () => {
    if (!registrationUrl) return;
    try {
      await navigator.clipboard.writeText(registrationUrl);
      setCopied(true);
      onNotify?.('success', 'Student registration URL copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify?.('error', 'Unable to copy link automatically.');
    }
  };

  const handlePrint = () => {
    if (!qrData?.matrix) return;
    window.print();
  };

  return (
    <>
      {/* Screen View */}
      <div className="no-print flex-1 min-h-0 overflow-y-auto pr-0.5 flex flex-col gap-3.5">
        <section className="rounded-[14px] bg-white dark:bg-[#111827] border border-[#EAE8E1]/70 dark:border-slate-800 p-5 sm:p-6 flex flex-col xl:flex-row gap-6 items-start xl:items-center justify-between transition-colors duration-300">
          {/* Left: Details & Actions */}
          <div className="flex-1 min-w-0 flex flex-col gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 text-[#1D4ED8] dark:text-blue-300 text-[11.5px] font-semibold mb-2.5">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">qr_code_2</span>
                <span>A4 Counter Standee &amp; Digital Pass</span>
              </div>
              <h2 className="font-headline text-[22px] font-bold text-navy dark:text-slate-100 leading-tight">
                QR Code Generator
              </h2>
              <p className="font-body text-[13.5px] text-slate-600 dark:text-slate-400 mt-1">
                Print-ready A4 QR poster displaying your college, counter number, and building location.
              </p>
            </div>

            {/* Counter & College Metadata Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-[10px] border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] px-3.5 py-2.5">
                <p className="font-label text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  College Name
                </p>
                <p className="font-title text-[13px] font-semibold text-navy dark:text-slate-100 truncate mt-0.5" title={displayCollege}>
                  {displayCollege}
                </p>
              </div>
              <div className="rounded-[10px] border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] px-3.5 py-2.5">
                <p className="font-label text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Counter No
                </p>
                <p className="font-title text-[13px] font-semibold text-navy dark:text-slate-100 truncate mt-0.5 tabular-nums">
                  {counterLabel}{counterName ? ` • ${counterName}` : ''}
                </p>
              </div>
              <div className="rounded-[10px] border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] px-3.5 py-2.5">
                <p className="font-label text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Building Name
                </p>
                <p className="font-title text-[13px] font-semibold text-navy dark:text-slate-100 truncate mt-0.5" title={buildingName}>
                  {buildingName}
                </p>
              </div>
            </div>

            {!isConfigured ? (
              <div className="rounded-[10px] border border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-500/10 p-4 flex flex-col gap-2.5">
                <div className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[20px] text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">warning</span>
                  <div>
                    <p className="font-title text-[13.5px] font-semibold text-amber-900 dark:text-amber-200">
                      Public Application URL Not Configured
                    </p>
                    <p className="font-body text-[12px] text-amber-800 dark:text-amber-300 mt-0.5">
                      Localhost URLs cannot be scanned by external student mobile cameras. Configure <code className="font-mono font-semibold">VITE_PUBLIC_APP_URL</code> in production or enter your deployed Vercel/LAN URL below (e.g., <code className="font-mono">https://your-app.vercel.app</code>).
                    </p>
                  </div>
                </div>
                <input
                  type="url"
                  value={customBaseUrl}
                  onChange={(e) => setCustomBaseUrl(e.target.value)}
                  placeholder="https://your-deployed-app.vercel.app"
                  aria-label="Deployed application base URL"
                  className="w-full min-h-[38px] px-3 rounded-[8px] border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-[#0F172A] font-mono text-[12.5px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            ) : (
              <div className="rounded-[10px] border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0F172A] p-3.5 flex flex-col gap-1.5">
                <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Student Registration URL
                </span>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <a
                    href={registrationUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-[13px] font-medium text-[#2563EB] dark:text-blue-400 hover:underline break-all"
                  >
                    {registrationUrl}
                  </a>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    Public Route Verified
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={!qrData?.matrix}
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-[9px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-body text-[13px] font-semibold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
                <span>Download PNG</span>
              </button>

              <button
                type="button"
                disabled={!qrData?.matrix}
                onClick={handleDownloadSvg}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-[9px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-body text-[13px] font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">code</span>
                <span>Download SVG</span>
              </button>

              <button
                type="button"
                disabled={!qrData?.matrix}
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-[9px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-body text-[13px] font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">print</span>
                <span>Print A4 Poster</span>
              </button>

              <button
                type="button"
                disabled={!isConfigured}
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-[9px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-body text-[13px] font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {copied ? 'check' : 'content_copy'}
                </span>
                <span>{copied ? 'Copied Link' : 'Copy Registration Link'}</span>
              </button>
            </div>
          </div>

          {/* Right: Premium Poster Live Preview */}
          <div className="shrink-0 w-full xl:w-[340px] rounded-[18px] border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-[#0F172A] shadow-[0_12px_32px_-12px_rgba(15,41,92,0.16)] overflow-hidden">
            {/* Institutional Header Band */}
            <div className="bg-gradient-to-r from-[#0F295C] to-[#1E3A8A] px-5 py-4 text-center text-white">
              <p className="font-label text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-200">
                SmartCampus Queue System
              </p>
              <h3 className="font-headline text-[15px] font-bold leading-snug mt-1 line-clamp-2">
                {displayCollege}
              </h3>
            </div>

            {/* QR Frame Body */}
            <div className="px-5 py-5 flex flex-col items-center text-center bg-gradient-to-b from-slate-50/70 to-white dark:from-slate-900/60 dark:to-[#0F172A]">
              <p className="font-headline text-[15px] font-bold text-[#0F295C] dark:text-slate-100 mb-3">
                Scan to Get Your Token
              </p>

              {qrData?.svgMarkup ? (
                <div className="relative p-3 bg-white rounded-[14px] border border-slate-200 shadow-sm">
                  <span className="absolute -top-1 -left-1 w-4 h-4 border-t-[3px] border-l-[3px] border-[#2563EB] rounded-tl-[6px]" aria-hidden="true"></span>
                  <span className="absolute -top-1 -right-1 w-4 h-4 border-t-[3px] border-r-[3px] border-[#2563EB] rounded-tr-[6px]" aria-hidden="true"></span>
                  <span className="absolute -bottom-1 -left-1 w-4 h-4 border-b-[3px] border-l-[3px] border-[#2563EB] rounded-bl-[6px]" aria-hidden="true"></span>
                  <span className="absolute -bottom-1 -right-1 w-4 h-4 border-b-[3px] border-r-[3px] border-[#2563EB] rounded-br-[6px]" aria-hidden="true"></span>
                  <div dangerouslySetInnerHTML={{ __html: qrData.svgMarkup }} />
                </div>
              ) : (
                <div className="w-[224px] h-[224px] rounded-[12px] bg-white dark:bg-slate-900 border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center p-5 text-center gap-2">
                  <span className="material-symbols-outlined text-[38px] text-slate-400">qr_code_2</span>
                  <p className="font-body text-[12px] text-slate-500 dark:text-slate-400">
                    {qrData?.error || 'Configure a public application URL to preview the scannable QR code.'}
                  </p>
                </div>
              )}

              {/* Counter & Building Badges */}
              <div className="w-full grid grid-cols-2 gap-2 mt-4">
                <div className="rounded-[10px] border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 py-2 text-center">
                  <p className="font-label text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Counter No
                  </p>
                  <p className="font-title text-[12.5px] font-bold text-[#0F295C] dark:text-slate-100 truncate mt-0.5 tabular-nums">
                    {counterLabel}
                  </p>
                </div>
                <div className="rounded-[10px] border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 py-2 text-center">
                  <p className="font-label text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Building
                  </p>
                  <p className="font-title text-[12.5px] font-bold text-[#0F295C] dark:text-slate-100 truncate mt-0.5" title={buildingName}>
                    {buildingName}
                  </p>
                </div>
              </div>

              <p className="font-body text-[11.5px] text-slate-500 dark:text-slate-400 mt-3">
                Point your mobile camera to join the queue
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Print-Only A4 Poster View (Fits Single A4 Portrait Page) */}
      {qrData?.printSvgMarkup && (
        <div className="print-only-poster hidden flex-col justify-between bg-white text-slate-900 border-[2px] border-slate-200 rounded-[20px] overflow-hidden">
          {/* Top Institutional Header */}
          <div className="bg-[#0F295C] text-white px-10 py-8 text-center">
            <p className="font-label text-[12px] font-semibold uppercase tracking-[0.22em] text-blue-200">
              SmartCampus Queue Management System
            </p>
            <h1 className="font-headline text-[30px] font-extrabold leading-tight tracking-tight mt-2">
              {displayCollege}
            </h1>
          </div>

          {/* Center QR Hero */}
          <div className="flex-1 flex flex-col items-center justify-center px-10 py-6 text-center">
            <h2 className="font-headline text-[34px] font-extrabold text-[#0F295C] tracking-tight">
              Scan to Get Your Token
            </h2>
            <p className="font-body text-[16px] text-slate-600 mt-1.5 mb-7">
              Scan this QR code using your mobile camera to join the queue instantly.
            </p>

            {/* Framed QR Code with Corner Accents */}
            <div className="relative p-6 bg-white rounded-[24px] border-2 border-slate-200 shadow-sm">
              <span className="absolute -top-1.5 -left-1.5 w-7 h-7 border-t-[4px] border-l-[4px] border-[#2563EB] rounded-tl-[10px]" aria-hidden="true"></span>
              <span className="absolute -top-1.5 -right-1.5 w-7 h-7 border-t-[4px] border-r-[4px] border-[#2563EB] rounded-tr-[10px]" aria-hidden="true"></span>
              <span className="absolute -bottom-1.5 -left-1.5 w-7 h-7 border-b-[4px] border-l-[4px] border-[#2563EB] rounded-bl-[10px]" aria-hidden="true"></span>
              <span className="absolute -bottom-1.5 -right-1.5 w-7 h-7 border-b-[4px] border-r-[4px] border-[#2563EB] rounded-br-[10px]" aria-hidden="true"></span>
              <div dangerouslySetInnerHTML={{ __html: qrData.printSvgMarkup }} />
            </div>

            <div className="mt-4 inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-[#1D4ED8] font-label text-[12px] font-bold uppercase tracking-[0.16em]">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">qr_code_scanner</span>
              <span>Scan With Camera</span>
            </div>

            {/* Prominent Counter No & Building Name */}
            <div className="w-full max-w-[540px] grid grid-cols-2 gap-4 mt-8">
              <div className="rounded-[14px] border border-slate-200 bg-slate-50 px-5 py-4 text-center">
                <p className="font-label text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                  Counter Number
                </p>
                <p className="font-headline text-[22px] font-bold text-[#0F295C] mt-1 tabular-nums">
                  {counterLabel}
                </p>
                {counterName && (
                  <p className="font-body text-[12.5px] text-slate-600 mt-0.5">{counterName}</p>
                )}
              </div>

              <div className="rounded-[14px] border border-slate-200 bg-slate-50 px-5 py-4 text-center">
                <p className="font-label text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                  Building Name
                </p>
                <p className="font-headline text-[22px] font-bold text-[#0F295C] mt-1">
                  {buildingName}
                </p>
                {counter?.department && (
                  <p className="font-body text-[12.5px] text-slate-600 mt-0.5">{counter.department}</p>
                )}
              </div>
            </div>
          </div>

          {/* Bottom 3-Step Strip & URL */}
          <div className="border-t border-slate-200 bg-slate-50/80 px-10 py-5 flex flex-col items-center gap-3">
            <div className="flex items-center justify-center gap-8 text-[13px] font-medium text-slate-700">
              <span>1. Open Phone Camera</span>
              <span className="text-slate-300">•</span>
              <span>2. Scan QR Code</span>
              <span className="text-slate-300">•</span>
              <span>3. Get Digital Token</span>
            </div>
            <p className="font-mono text-[11.5px] text-slate-500">{registrationUrl}</p>
          </div>
        </div>
      )}
    </>
  );
}
