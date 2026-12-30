/**
 * Post-deploy health check & automatic rollback script.
 * Polls backend /api/health and frontend URL; if unhealthy or 5xx error rate rises,
 * triggers automatic rollback on Render and/or Vercel.
 */

const HEALTH_URL = String(process.env.RENDER_HEALTH_URL || '').trim();
const FRONTEND_URL = String(process.env.VERCEL_URL || '').trim();
const RENDER_API_KEY = String(process.env.RENDER_API_KEY || '').trim();
const RENDER_SERVICE_ID = String(process.env.RENDER_SERVICE_ID || '').trim();
const VERCEL_TOKEN = String(process.env.VERCEL_TOKEN || '').trim();

const CHECK_ATTEMPTS = Math.max(1, Number(process.env.HEALTH_CHECK_ATTEMPTS || 6));
const CHECK_INTERVAL_MS = Math.max(1000, Number(process.env.HEALTH_CHECK_INTERVAL_MS || 10000));
const MAX_ERROR_RATE = Number(process.env.MAX_ERROR_RATE_PERCENT || 10);

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function checkBackendHealth() {
  if (!HEALTH_URL) return { ok: true, skipped: true };
  const res = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(10000) });
  const data = await res.json().catch(() => ({}));
  const healthy =
    res.ok &&
    data?.ok === true &&
    data?.dbConnected === true &&
    Number(data?.errorRatePercent || 0) < MAX_ERROR_RATE;
  return { ok: healthy, status: res.status, data };
}

async function checkFrontendHealth() {
  if (!FRONTEND_URL) return { ok: true, skipped: true };
  const res = await fetch(FRONTEND_URL, { signal: AbortSignal.timeout(10000) });
  return { ok: res.ok, status: res.status };
}

async function rollbackRender() {
  if (!RENDER_API_KEY || !RENDER_SERVICE_ID) {
    console.warn('Skipping Render rollback: RENDER_API_KEY or RENDER_SERVICE_ID not configured.');
    return false;
  }
  const listRes = await fetch(
    `https://api.render.com/v1/services/${encodeURIComponent(RENDER_SERVICE_ID)}/deploys?limit=5`,
    {
      headers: { Authorization: `Bearer ${RENDER_API_KEY}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000)
    }
  );
  if (!listRes.ok) {
    console.error('Failed to list Render deploys for rollback:', listRes.status);
    return false;
  }
  const deploys = await listRes.json();
  const previousLive = (Array.isArray(deploys) ? deploys : [])
    .map((item) => item?.deploy || item)
    .slice(1)
    .find((d) => d?.id && d?.status === 'live');
  if (!previousLive?.id) {
    console.error('No previous live Render deploy found to roll back to.');
    return false;
  }
  const rbRes = await fetch(
    `https://api.render.com/v1/services/${encodeURIComponent(RENDER_SERVICE_ID)}/deploys/${encodeURIComponent(previousLive.id)}/rollback`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${RENDER_API_KEY}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000)
    }
  );
  console.log(`Render rollback to ${previousLive.id} -> HTTP ${rbRes.status}`);
  return rbRes.ok;
}

async function rollbackVercel() {
  if (!VERCEL_TOKEN || !FRONTEND_URL) {
    console.warn('Skipping Vercel rollback: VERCEL_TOKEN or VERCEL_URL not configured.');
    return false;
  }
  const { execSync } = await import('node:child_process');
  try {
    execSync(`npx vercel rollback --token=${VERCEL_TOKEN} --yes`, { stdio: 'inherit' });
    return true;
  } catch (err) {
    console.error('Vercel rollback failed:', err.message);
    return false;
  }
}

async function main() {
  if (!HEALTH_URL && !FRONTEND_URL) {
    console.log('No RENDER_HEALTH_URL or VERCEL_URL set; exiting without remote checks.');
    return;
  }

  let consecutiveFailures = 0;
  for (let i = 1; i <= CHECK_ATTEMPTS; i += 1) {
    try {
      const [be, fe] = await Promise.all([checkBackendHealth(), checkFrontendHealth()]);
      console.log(`[Health Check ${i}/${CHECK_ATTEMPTS}] backend=${JSON.stringify(be)} frontend=${JSON.stringify(fe)}`);
      if (!be.ok || !fe.ok) {
        consecutiveFailures += 1;
      } else {
        consecutiveFailures = 0;
      }
    } catch (err) {
      consecutiveFailures += 1;
      console.error(`[Health Check ${i}/${CHECK_ATTEMPTS}] error:`, err.message);
    }

    if (consecutiveFailures >= 2) {
      console.error('Health checks failed or error rate exceeded threshold. Triggering automatic rollback...');
      await Promise.all([rollbackRender(), rollbackVercel()]);
      process.exit(1);
    }
    if (i < CHECK_ATTEMPTS) await sleep(CHECK_INTERVAL_MS);
  }
  console.log('All post-deploy health checks passed.');
}

main();
