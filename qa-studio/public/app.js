const state = {
  authenticated: false,
  username: '',
  tab: 'dashboard',
  sidebarCollapsed: false,
  dark: localStorage.getItem('qa_studio_dark') === '1',
  overview: null,
  running: false,
  selectedIds: new Set(),
  categoryFilter: 'ALL',
  statusFilter: 'ALL',
  search: '',
  detailTest: null,
  loginError: '',
  connMsg: ''
};

if (state.dark) document.documentElement.classList.add('dark');

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function badgeCls(status) {
  if (status === 'PASS') return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
  if (status === 'FAIL') return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
  if (status === 'WARNING') return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
  if (status === 'SKIPPED') return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  if (status === 'RUNNING') return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30';
  return 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800/60 dark:text-slate-400 dark:border-slate-700';
}

async function init() {
  try {
    const sess = await apiFetch('/api/studio/session');
    state.authenticated = Boolean(sess.authenticated);
    state.username = sess.username || '';
    if (state.authenticated) {
      state.overview = await apiFetch('/api/studio/overview');
    }
  } catch {
    state.authenticated = false;
  }
  render();
}

function getMergedRows() {
  const tests = state.overview?.registry?.tests || [];
  const latest = state.overview?.latestRun;
  const map = new Map((latest?.results || []).map((r) => [r.id, r]));
  return tests.map((t) => {
    const r = map.get(t.id);
    return {
      ...t,
      status: state.running ? 'RUNNING' : (r?.status || 'NOT TESTED'),
      actualResult: r?.actualResult || 'Not executed yet.',
      durationMs: r?.durationMs ?? 0,
      errorMessage: r?.errorMessage || '',
      diagnostic: r?.diagnostic || null
    };
  });
}

function renderLogin() {
  return `
    <div class="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
      <div class="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-5">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
            <span class="material-symbols-outlined">terminal</span>
          </div>
          <div>
            <h1 class="text-lg font-bold">SmartCampus QA Studio</h1>
            <p class="text-xs text-slate-500 dark:text-slate-400">Standalone QA Automation &amp; Diagnostics</p>
          </div>
        </div>
        ${state.loginError ? `<div class="p-3 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">${esc(state.loginError)}</div>` : ''}
        <form id="login-form" class="space-y-3.5">
          <div>
            <label class="block text-xs font-semibold mb-1">Tester Username</label>
            <input name="username" required placeholder="Enter username" class="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
          </div>
          <div>
            <label class="block text-xs font-semibold mb-1">Password</label>
            <input name="password" type="password" required placeholder="Enter password" class="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
          </div>
          <button type="submit" class="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">Sign In to QA Studio</button>
        </form>
      </div>
    </div>
  `;
}

function render() {
  const root = document.getElementById('app');
  if (!state.authenticated) {
    root.innerHTML = renderLogin();
    document.getElementById('login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      state.loginError = '';
      const fd = new FormData(e.target);
      try {
        await apiFetch('/api/studio/login', {
          method: 'POST',
          body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') })
        });
        state.authenticated = true;
        state.overview = await apiFetch('/api/studio/overview');
        render();
      } catch (err) {
        state.loginError = err.message;
        render();
      }
    });
    return;
  }

  const rows = getMergedRows();
  const categories = state.overview?.registry?.categories || [];
  const latestRun = state.overview?.latestRun;
  const health = latestRun?.health || state.overview?.health || {};
  const conn = state.overview?.connection || {};
  const history = state.overview?.history || [];

  const total = rows.length;
  const passed = rows.filter((r) => r.status === 'PASS').length;
  const failed = rows.filter((r) => r.status === 'FAIL').length;
  const warnings = rows.filter((r) => r.status === 'WARNING').length;
  const skipped = rows.filter((r) => r.status === 'SKIPPED').length;
  const pending = rows.filter((r) => r.status === 'NOT TESTED').length;
  const executed = total - pending;
  const successRate = executed > 0 ? Math.round((passed / executed) * 100) : 0;

  const q = state.search.trim().toLowerCase();
  const filtered = rows.filter((r) => {
    if (state.categoryFilter !== 'ALL' && r.category !== state.categoryFilter) return false;
    if (state.statusFilter !== 'ALL' && r.status !== state.statusFilter) return false;
    if (!q) return true;
    return r.id.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q);
  });

  root.innerHTML = `
    <div class="min-h-screen flex bg-slate-50 dark:bg-slate-950">
      <aside class="${state.sidebarCollapsed ? 'w-16' : 'w-60'} shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-all duration-200">
        <div class="h-14 px-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          ${state.sidebarCollapsed ? '' : '<span class="font-bold text-sm truncate">SmartCampus QA Studio</span>'}
          <button id="toggle-sidebar" class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" title="Toggle sidebar">
            <span class="material-symbols-outlined text-[18px]">menu</span>
          </button>
        </div>
        <nav class="flex-1 p-2 space-y-1">
          ${[
            { id: 'dashboard', icon: 'science', label: 'Test Runner' },
            { id: 'connection', icon: 'cable', label: 'Connection Settings' },
            { id: 'history', icon: 'history', label: 'Test History' }
          ].map((item) => `
            <button data-tab="${item.id}" class="w-full h-10 px-2.5 rounded-lg flex items-center gap-2.5 text-sm font-medium ${state.tab === item.id ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}">
              <span class="material-symbols-outlined text-[19px]">${item.icon}</span>
              ${state.sidebarCollapsed ? '' : `<span>${item.label}</span>`}
            </button>
          `).join('')}
        </nav>
        <div class="p-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
          <button id="toggle-theme" class="w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
            <span class="material-symbols-outlined text-[18px]">${state.dark ? 'light_mode' : 'dark_mode'}</span>
            ${state.sidebarCollapsed ? '' : `<span>${state.dark ? 'Light Mode' : 'Dark Mode'}</span>`}
          </button>
          <button id="logout-btn" class="w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10">
            <span class="material-symbols-outlined text-[18px]">logout</span>
            ${state.sidebarCollapsed ? '' : '<span>Sign Out</span>'}
          </button>
        </div>
      </aside>

      <main class="flex-1 min-w-0 p-5 space-y-4 overflow-y-auto">
        <header class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="text-base font-bold">SmartCampus QA Automation &amp; Diagnostics</h1>
            <p class="text-xs text-slate-500 dark:text-slate-400">Target: ${esc(conn.backendUrl)} • Env: <strong class="uppercase">${esc(conn.environment)}</strong></p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button id="run-all-btn" ${state.running ? 'disabled' : ''} class="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60">
              ${state.running ? 'Running Complete Test...' : 'RUN COMPLETE SYSTEM TEST'}
            </button>
            <button id="run-selected-btn" ${state.running || state.selectedIds.size === 0 ? 'disabled' : ''} class="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-50">
              Run Selected (${state.selectedIds.size})
            </button>
            <button id="run-failed-btn" ${state.running || failed === 0 ? 'disabled' : ''} class="h-9 px-3 rounded-lg border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium disabled:opacity-50">
              Run Failed Again
            </button>
            ${latestRun ? `
              <a href="/api/studio/export/${esc(latestRun.runId)}?format=json" class="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center">Export JSON</a>
              <a href="/api/studio/export/${esc(latestRun.runId)}?format=csv" class="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center">Export CSV</a>
              <button id="print-pdf-btn" class="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">Print / Save PDF</button>
            ` : ''}
          </div>
        </header>

        ${state.tab === 'connection' ? `
          <section class="max-w-xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h2 class="text-sm font-bold">Project Connection Settings</h2>
            ${state.connMsg ? `<div class="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-xs text-blue-700 dark:text-blue-300">${esc(state.connMsg)}</div>` : ''}
            <form id="conn-form" class="space-y-3">
              <div>
                <label class="block text-xs font-semibold mb-1">SmartCampus Frontend URL</label>
                <input name="frontendUrl" value="${esc(conn.frontendUrl || '')}" class="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono" />
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">SmartCampus Backend URL</label>
                <input name="backendUrl" value="${esc(conn.backendUrl || '')}" class="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono" />
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">Environment</label>
                <select name="environment" class="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                  <option value="development" ${conn.environment === 'development' ? 'selected' : ''}>Development</option>
                  <option value="staging" ${conn.environment === 'staging' ? 'selected' : ''}>Staging</option>
                  <option value="production" ${conn.environment === 'production' ? 'selected' : ''}>Production (Read-Only Default)</option>
                </select>
              </div>
              <button type="submit" class="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">Save &amp; Test Connection</button>
            </form>
          </section>
        ` : state.tab === 'history' ? `
          <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 overflow-x-auto">
            <h2 class="text-sm font-bold mb-3">Test Execution History</h2>
            <table class="w-full text-left text-xs border-collapse">
              <thead><tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th class="py-2 px-3">Run ID</th><th class="py-2 px-3">Date</th><th class="py-2 px-3">Env</th><th class="py-2 px-3">Passed</th><th class="py-2 px-3">Failed</th><th class="py-2 px-3">Warnings</th><th class="py-2 px-3">Duration</th></tr></thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                ${history.map((h) => `
                  <tr>
                    <td class="py-2 px-3 font-mono">${esc(h.runId)}</td>
                    <td class="py-2 px-3">${esc(new Date(h.executedAt).toLocaleString())}</td>
                    <td class="py-2 px-3 uppercase">${esc(h.environment)}</td>
                    <td class="py-2 px-3 text-emerald-600 font-semibold">${h.summary?.passed ?? 0}</td>
                    <td class="py-2 px-3 text-rose-600 font-semibold">${h.summary?.failed ?? 0}</td>
                    <td class="py-2 px-3 text-amber-600 font-semibold">${h.summary?.warnings ?? 0}</td>
                    <td class="py-2 px-3 font-mono">${h.totalDurationMs ?? 0}ms</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </section>
        ` : `
          <section class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            ${[
              { label: 'Total Tests', val: total },
              { label: 'Passed', val: passed },
              { label: 'Failed / Critical', val: failed },
              { label: 'Warnings', val: warnings },
              { label: 'Skipped / Pending', val: `${skipped} / ${pending}` },
              { label: 'Success Rate', val: `${successRate}%` }
            ].map((c) => `
              <div class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3">
                <p class="text-[11px] text-slate-500">${c.label}</p>
                <p class="font-mono text-lg font-bold mt-0.5">${c.val}</p>
              </div>
            `).join('')}
          </section>

          <section class="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            ${[
              { k: 'Backend', v: health.backend || 'UNKNOWN' },
              { k: 'Database', v: health.database || 'UNKNOWN' },
              { k: 'Frontend', v: health.frontend || 'UNKNOWN' },
              { k: 'Socket.IO', v: health.socketIo || 'POLLING_FALLBACK' }
            ].map((h) => `
              <div class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span class="font-medium text-slate-600 dark:text-slate-300">${h.k}</span>
                <span class="font-mono font-semibold">${esc(h.v)}</span>
              </div>
            `).join('')}
          </section>

          <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div class="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <select id="cat-filter" class="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
                  <option value="ALL">All Categories (${categories.length})</option>
                  ${categories.map((cat) => `<option value="${esc(cat)}" ${state.categoryFilter === cat ? 'selected' : ''}>${esc(cat)}</option>`).join('')}
                </select>
                <select id="status-filter" class="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
                  ${['ALL', 'PASS', 'FAIL', 'WARNING', 'SKIPPED', 'NOT TESTED'].map((st) => `<option value="${st}" ${state.statusFilter === st ? 'selected' : ''}>${st}</option>`).join('')}
                </select>
              </div>
              <input id="search-input" value="${esc(state.search)}" placeholder="Search tests..." class="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs w-60" />
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs border-collapse">
                <thead><tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th class="py-2.5 px-3 w-8"></th><th class="py-2.5 px-3">ID</th><th class="py-2.5 px-3">Category</th><th class="py-2.5 px-3">Test Name</th><th class="py-2.5 px-3">Actual Result</th><th class="py-2.5 px-3">Time</th><th class="py-2.5 px-3">Status</th></tr></thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                  ${filtered.map((r) => `
                    <tr data-detail="${esc(r.id)}" class="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                      <td class="py-2.5 px-3" onclick="event.stopPropagation()"><input type="checkbox" data-check="${esc(r.id)}" ${state.selectedIds.has(r.id) ? 'checked' : ''} /></td>
                      <td class="py-2.5 px-3 font-mono font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">${esc(r.id)}</td>
                      <td class="py-2.5 px-3 whitespace-nowrap">${esc(r.category)}</td>
                      <td class="py-2.5 px-3 font-medium">${esc(r.name)}</td>
                      <td class="py-2.5 px-3 max-w-xs truncate">${esc(r.actualResult)}</td>
                      <td class="py-2.5 px-3 font-mono whitespace-nowrap">${r.durationMs}ms</td>
                      <td class="py-2.5 px-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded-full border text-[11px] font-semibold ${badgeCls(r.status)}">${esc(r.status)}</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </section>
        `}
      </main>
    </div>

    ${state.detailTest ? `
      <div id="diag-backdrop" class="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50">
        <div class="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 max-h-[88vh] overflow-y-auto">
          <div class="flex items-start justify-between">
            <div>
              <span class="px-2 py-0.5 rounded-full border text-[11px] font-semibold ${badgeCls(state.detailTest.status)}">${esc(state.detailTest.status)} • ${esc(state.detailTest.id)}</span>
              <h3 class="text-base font-bold mt-1.5">${esc(state.detailTest.name)}</h3>
              <p class="text-xs text-slate-500">${esc(state.detailTest.category)}</p>
            </div>
            <button id="close-diag" class="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">✕</button>
          </div>
          <div class="text-xs space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <p><strong>Description:</strong> ${esc(state.detailTest.description)}</p>
            <p><strong>Expected:</strong> ${esc(state.detailTest.expectedResult)}</p>
            <p><strong>Actual:</strong> ${esc(state.detailTest.actualResult)}</p>
            <p><strong>File / API:</strong> <span class="font-mono text-blue-600 dark:text-blue-400">${esc(state.detailTest.relevantFileOrApi)}</span></p>
            ${state.detailTest.diagnostic ? `
              <div class="p-3 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 space-y-1">
                <p class="font-bold text-rose-700 dark:text-rose-300">Automatic Bug Diagnostic</p>
                ${state.detailTest.diagnostic.confirmedRootCause
                  ? `<p><strong>Confirmed Root Cause:</strong> ${esc(state.detailTest.diagnostic.confirmedRootCause)}</p>`
                  : `<p><strong>Possible Causes:</strong> ${(state.detailTest.diagnostic.possibleCauses || []).map(esc).join('; ')}</p>`}
                <p><strong>Recommended Fix:</strong> ${esc(state.detailTest.diagnostic.recommendedFix)}</p>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    ` : ''}
  `;

  document.getElementById('toggle-sidebar')?.addEventListener('click', () => { state.sidebarCollapsed = !state.sidebarCollapsed; render(); });
  document.getElementById('toggle-theme')?.addEventListener('click', () => {
    state.dark = !state.dark;
    localStorage.setItem('qa_studio_dark', state.dark ? '1' : '0');
    document.documentElement.classList.toggle('dark', state.dark);
    render();
  });
  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    await apiFetch('/api/studio/logout', { method: 'POST' });
    state.authenticated = false;
    render();
  });
  document.querySelectorAll('[data-tab]').forEach((el) => el.addEventListener('click', () => { state.tab = el.getAttribute('data-tab'); render(); }));
  document.getElementById('cat-filter')?.addEventListener('change', (e) => { state.categoryFilter = e.target.value; render(); });
  document.getElementById('status-filter')?.addEventListener('change', (e) => { state.statusFilter = e.target.value; render(); });
  document.getElementById('search-input')?.addEventListener('input', (e) => { state.search = e.target.value; render(); });
  document.querySelectorAll('[data-check]').forEach((el) => el.addEventListener('change', () => {
    const id = el.getAttribute('data-check');
    if (el.checked) state.selectedIds.add(id); else state.selectedIds.delete(id);
    render();
  }));
  document.querySelectorAll('[data-detail]').forEach((el) => el.addEventListener('click', () => {
    const id = el.getAttribute('data-detail');
    state.detailTest = rows.find((r) => r.id === id) || null;
    render();
  }));
  document.getElementById('close-diag')?.addEventListener('click', () => { state.detailTest = null; render(); });
  document.getElementById('diag-backdrop')?.addEventListener('click', (e) => { if (e.target.id === 'diag-backdrop') { state.detailTest = null; render(); } });
  document.getElementById('print-pdf-btn')?.addEventListener('click', () => window.print());

  const runSuite = async (testIds = null) => {
    state.running = true;
    render();
    try {
      const report = await apiFetch('/api/studio/run', { method: 'POST', body: JSON.stringify({ testIds }) });
      state.overview = {
        ...state.overview,
        latestRun: report,
        health: report.health,
        history: [report, ...(state.overview?.history || [])].slice(0, 15)
      };
    } finally {
      state.running = false;
      render();
    }
  };
  document.getElementById('run-all-btn')?.addEventListener('click', () => runSuite(null));
  document.getElementById('run-selected-btn')?.addEventListener('click', () => runSuite(Array.from(state.selectedIds)));
  document.getElementById('run-failed-btn')?.addEventListener('click', () => runSuite(rows.filter((r) => r.status === 'FAIL').map((r) => r.id)));

  document.getElementById('conn-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiFetch('/api/studio/connection', {
      method: 'POST',
      body: JSON.stringify({
        frontendUrl: fd.get('frontendUrl'),
        backendUrl: fd.get('backendUrl'),
        environment: fd.get('environment')
      })
    });
    state.overview = { ...state.overview, connection: res.connection, health: res.health };
    state.connMsg = `Connection tested — Backend: ${res.health.backend}, Frontend: ${res.health.frontend}, DB: ${res.health.database}`;
    render();
  });
}

init();
