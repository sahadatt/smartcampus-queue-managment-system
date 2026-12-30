import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getMyTokenId, getMyTokenUid } from '../api.js';
import { subscribeQueueRealtime } from '../socket.js';
import AnimatedModal from '../components/AnimatedModal.jsx';
import TokenPassCard, { computeEstSeconds, computeQueueMetrics } from '../components/TokenPassCard.jsx';

export default function StudentDigitalToken() {
  const [state, setState] = useState(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [serverOffset, setServerOffset] = useState(0);

  const [socketConnected, setSocketConnected] = useState(false);

  const loadState = async () => {
    try {
      const data = await api.getState({
        scope: 'token',
        tokenUid: getMyTokenUid(),
        tokenId: getMyTokenId()
      });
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
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') loadState();
    };
    window.addEventListener('focus', loadState);
    document.addEventListener('visibilitychange', onFocusOrVisible);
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
          const snap = payload.snapshot;
          if (snap.serverTime) {
            setServerOffset(snap.serverTime - Date.now());
          }
          const uid = getMyTokenUid();
          const id = getMyTokenId();
          const activeList = Array.isArray(snap.tokens) ? snap.tokens : [];
          const foundInActive = activeList.some((t) => (uid ? t.tokenUid === uid : id ? t.id === id : false));
          if (foundInActive || (!uid && !id) || payload.event === 'queue:reset') {
            setState((prev) => ({
              ...(prev || {}),
              ...snap,
              tokens: activeList
            }));
            return;
          }
          // Token may have just completed or been cancelled -> fetch once to get terminal status
          loadState();
          return;
        }
        loadState();
      },
      onConnectionChange: (connected) => setSocketConnected(connected)
    });
    return () => {
      window.removeEventListener('focus', loadState);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (bc) bc.close();
      unsubSocket();
    };
  }, []);

  useEffect(() => {
    const intervalMs = socketConnected ? 15000 : 4000;
    const timer = setInterval(loadState, intervalMs);
    return () => clearInterval(timer);
  }, [socketConnected]);

  const tokens = state?.tokens || [];
  const counter = state?.counter || {
    number: '01',
    name: 'Main Counter',
    location: 'Main Building',
    status: 'closed',
    pauseReason: ''
  };
  const rawCollege = state?.collegeName || counter.collegeName || '';
  const displayCollege =
    !rawCollege || rawCollege === 'Enter College Name'
      ? 'College details not configured'
      : rawCollege;
  const myUid = getMyTokenUid();
  const myId = getMyTokenId();
  const myToken = myUid
    ? tokens.find((t) => t.tokenUid === myUid)
    : myId
      ? tokens.find((t) => t.id === myId)
      : undefined;
  const { serving, ahead, isTerminal } = useMemo(
    () => computeQueueMetrics(tokens, myToken),
    [tokens, myToken]
  );

  useEffect(() => {
    if (!state || isTerminal || (counter.status !== 'active' && !counter.preOpenActive && !counter.waitingForAdmin)) return undefined;
    if (!serving && !counter.preOpenActive && !counter.waitingForAdmin) return undefined;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [Boolean(state), Boolean(serving), isTerminal, counter.status, counter.preOpenActive, counter.waitingForAdmin]);

  const estSeconds = computeEstSeconds(counter, ahead, isTerminal, nowMs + serverOffset, Boolean(serving));

  const handleConfirmCancel = async () => {
    if (!myToken) return;
    const prevState = state;
    const targetId = myToken.id;
    setActionError('');
    setCancelOpen(false);
    setState((prev) =>
      prev
        ? {
            ...prev,
            tokens: (prev.tokens || []).map((t) =>
              t.id === targetId ? { ...t, status: 'cancelled' } : t
            )
          }
        : prev
    );
    try {
      await api.cancelToken(targetId);
      await loadState();
    } catch (err) {
      setState(prevState);
      setActionError(err?.message || 'Unable to cancel token. Please try again.');
    }
  };

  return (
    <div className="h-[100dvh] overflow-hidden max-w-md mx-auto flex flex-col bg-white">
      <header className="shrink-0 bg-light-surface-container-lowest border-b border-light-outline-variant/60 px-3.5 py-2.5 flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-8 h-8 rounded bg-navy text-on-navy flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[18px]">school</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-title text-[13.5px] sm:text-[15px] font-semibold text-navy leading-tight whitespace-nowrap truncate">
              {displayCollege}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant whitespace-nowrap truncate">
              {counter.number ? (String(counter.number).toLowerCase().startsWith('counter') ? counter.number : `Counter ${counter.number}`) : 'Counter 01'} • {counter.name || 'Main Counter'}
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 min-h-0 px-3.5 py-2.5 flex flex-col justify-center overflow-hidden">
        {actionError && (
          <div role="alert" className="mb-2 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-[12.5px] text-rose-700 font-medium">
            {actionError}
          </div>
        )}
        <TokenPassCard
          token={myToken}
          counter={counter}
          serving={serving}
          ahead={ahead}
          estSeconds={estSeconds}
          isTerminal={isTerminal}
          nowMs={nowMs + serverOffset}
          loaded={Boolean(state)}
          footer={
            <footer className="flex justify-center pt-2">
              {isTerminal ? (
                <Link
                  to="/join"
                  className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded bg-[#1769E8] text-white shadow-sm hover:-translate-y-0.5 hover:scale-[1.01] hover:shadow-md hover:brightness-110 active:translate-y-0 active:scale-[0.96] active:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8] focus-visible:ring-offset-2 transition-all duration-200 ease-out"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add_circle</span>
                  <span className="font-label text-label-lg">Join New Token</span>
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={isTerminal || myToken?.status === 'serving'}
                  onClick={() => setCancelOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded bg-status-red text-on-status-red shadow-sm enabled:hover:-translate-y-0.5 enabled:hover:scale-[1.01] enabled:hover:shadow-md enabled:hover:brightness-110 enabled:active:translate-y-0 enabled:active:scale-[0.96] enabled:active:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-status-red focus-visible:ring-offset-2 transition-all duration-200 ease-out disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">cancel</span>
                  <span className="font-label text-label-lg">Cancel Token</span>
                </button>
              )}
            </footer>
          }
        />
      </main>

      <AnimatedModal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        labelledBy="student-cancel-title"
        backdropClassName="p-page-margin"
        panelClassName="bg-light-surface-container-lowest rounded-xl max-w-sm p-gutter-lg shadow-xl flex flex-col gap-gutter-md"
      >
        <h2 id="student-cancel-title" className="font-title text-title-lg text-navy">Cancel your queue token?</h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Your spot in the queue will be released immediately. You can rejoin later if the counter is active.
        </p>
        <div className="flex items-center justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={() => setCancelOpen(false)}
            className="min-h-[44px] px-4 rounded bg-light-surface-container-low text-navy"
          >
            <span className="font-label text-label-lg">Keep Token</span>
          </button>
          <button
            type="button"
            onClick={handleConfirmCancel}
            className="min-h-[44px] px-4 rounded bg-status-red text-on-status-red"
          >
            <span className="font-label text-label-lg">Yes, Cancel</span>
          </button>
        </div>
      </AnimatedModal>
    </div>
  );
}
