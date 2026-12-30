import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AutoSpin, SPIN_COUNTS, defaultAutoSettings, validateAutoSettings } from './autoSpin.js';
import './autoSpin.css';

const fmt = (n) => '$' + Number(Math.abs(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(n);

export function useAutoSpin({ spin, balance, maxBet, bet, playerId, unlock, blocked }) {
  const latest = useRef(null);
  latest.current = { spin, balance, maxBet, bet, playerId, unlock, blocked };
  const [state, setState] = useState({ active: false, inFlight: false, played: 0, remaining: 0, net: 0, reason: null });
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  openRef.current = open;
  const [controller] = useState(() => new AutoSpin({
    spin: (run) => latest.current.spin(run),
    onChange: setState,
    available: () => {
      const c = controllerRef.current;
      return !!c && !document.hidden && window.location.pathname === c.path && latest.current.playerId === c.playerId && !latest.current.blocked;
    },
  }));
  const controllerRef = useRef(controller);

  useEffect(() => {
    const alive = { path: window.location.pathname };
    const leave = (reason) => controller.stop(reason);
    const visibility = () => { if (document.hidden) leave('hidden'); };
    const navigation = () => { if (window.location.pathname !== alive.path) leave('left'); };
    const pagehide = () => leave('left');
    const security = () => leave('security');
    const freeze = () => leave('hidden');
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('freeze', freeze);
    window.addEventListener('pagehide', pagehide);
    window.addEventListener('popstate', navigation);
    window.addEventListener('bba:detention', security);
    return () => {
      leave('left');
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('freeze', freeze);
      window.removeEventListener('pagehide', pagehide);
      window.removeEventListener('popstate', navigation);
      window.removeEventListener('bba:detention', security);
    };
  }, [controller]);

  useEffect(() => { controller.stop('left'); setOpen(false); }, [controller, playerId]);

  const start = (settings) => {
    const c = latest.current;
    if (controller.locked || c.blocked || document.hidden) return;
    controller.path = window.location.pathname;
    controller.playerId = c.playerId;
    c.unlock?.();
    setOpen(false);
    controller.start(settings, { balance: c.balance, maxBet: c.maxBet, bet: c.bet });
  };

  return {
    ...state,
    locked: state.active || state.inFlight,
    controller,
    open,
    openRef,
    setOpen,
    start,
    stop: () => controller.stop('stopped'),
  };
}

const REASONS = {
  count: 'Finished',
  stopped: 'Stopped',
  bonus: 'Stopped on bonus',
  bigWin: 'Stopped on big win',
  balance: 'Balance limit reached',
  loss: 'Loss limit reached',
  funds: 'Not enough for this bet',
  hidden: 'Stopped while away',
  left: 'Stopped',
  security: 'Stopped for security check',
  error: 'Stopped: spin failed',
  break: 'Break time',
  reality: 'Stopped for session check-in',
};

export function AutoSpinBar({ auto, balance, bet, disabled, theme, overlay = false }) {
  const { controller } = auto;
  const show = !disabled;
  const stop = <button type="button" className="as-stop" onClick={auto.stop} data-test="auto-stop"><span aria-hidden="true">■</span> STOP</button>;
  return (
    <div className={'as-bar as-' + theme + (auto.active ? ' is-active' : '')} data-test="auto-bar">
      {auto.active ? (
        <>
          <div className="as-status" role="status" aria-live="polite">
            <span data-test="auto-remaining"><b>{auto.remaining === Infinity ? '∞' : auto.remaining}</b> {auto.remaining === Infinity ? '' : 'left'}</span>
            <span>Net <b className={auto.net > 0 ? 'pos' : auto.net < 0 ? 'neg' : ''} data-test="auto-net">{signed(auto.net)}</b></span>
          </div>
          {stop}
          {overlay && createPortal(
            <div className="as-overlay-stop" data-test="auto-overlay">
              <span>{auto.remaining === Infinity ? '∞' : auto.remaining + ' left'} · Net {signed(auto.net)}</span>
              <button type="button" className="as-stop" onClick={auto.stop} data-test="auto-stop-overlay"><span aria-hidden="true">■</span> STOP</button>
            </div>, document.body)}
        </>
      ) : (
        <>
          <div className="as-result" role="status" data-test="auto-result">
            {auto.reason ? <>
              <span>{auto.inFlight ? 'Stopping after this spin' : REASONS[auto.reason]}</span>
              <span className="as-result-nums">{auto.played} {auto.played === 1 ? 'spin' : 'spins'} · Net <b className={auto.net > 0 ? 'pos' : auto.net < 0 ? 'neg' : ''} data-test="auto-net">{signed(auto.net)}</b></span>
            </> : <span className="as-idle">Choose your spins and when to stop</span>}
          </div>
          <button type="button" className="as-open" onClick={() => auto.setOpen(true)} disabled={!show || controller.locked || auto.inFlight}
            aria-label="Set up auto spin" aria-haspopup="dialog" data-test="auto-open">
            Auto spin <span aria-hidden="true">↻</span>
          </button>
        </>
      )}
      {auto.open && <AutoSettings auto={auto} balance={balance} bet={bet} theme={theme} />}
    </div>
  );
}

function AutoSettings({ auto, balance, bet, theme }) {
  const [s, setS] = useState(() => auto.controller.settings || defaultAutoSettings(balance, bet));
  const [error, setError] = useState('');
  const dialog = useRef(null);
  const set = (patch) => { setError(''); setS((x) => ({ ...x, ...patch })); };

  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); auto.setOpen(false); }
      if (e.key === 'Tab' && dialog.current) {
        const items = [...dialog.current.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)')];
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); previous?.focus?.({ preventScroll: true }); };
  }, []);

  const submit = () => {
    const err = validateAutoSettings(s);
    if (err) { setError(err); return; }
    if (s.balance && Number(balance) < Number(s.minBalance)) { setError('Your balance is already below that limit.'); return; }
    auto.controller.settings = { ...s };
    auto.start(s);
  };

  return createPortal(
    <div className={'as-bg as-' + theme} onClick={() => auto.setOpen(false)}>
      <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-title" ref={dialog} onClick={(e) => e.stopPropagation()} data-test="auto-dialog">
        <header>
          <h2 id="as-title">Auto spin</h2>
          <button type="button" className="as-close" onClick={() => auto.setOpen(false)} aria-label="Close auto spin">×</button>
        </header>
        <div className="as-label">Spins at {fmt(bet)} each</div>
        <div className="as-counts" role="group" aria-label="Number of spins">
          {SPIN_COUNTS.map((n) => (
            <button type="button" key={String(n)} aria-pressed={s.count === n} aria-label={n === Infinity ? 'Unlimited spins' : n + ' spins'}
              onClick={() => set({ count: n })} data-test={'auto-count-' + (n === Infinity ? 'inf' : n)}>{n === Infinity ? '∞' : n}</button>
          ))}
        </div>
        <div className="as-label">Stop when</div>
        <div className="as-conditions">
          <div className="as-condition">
            <label><input type="checkbox" checked={s.bonus} onChange={(e) => set({ bonus: e.target.checked })} data-test="auto-bonus" /> Bonus or free spins</label>
          </div>
          <div className="as-condition">
            <label><input type="checkbox" checked={s.bigWin} onChange={(e) => set({ bigWin: e.target.checked })} data-test="auto-big" /> One win of at least</label>
            <div className="as-multi" role="group" aria-label="Big win multiple">
              {[10, 25, 50].map((x) => <button type="button" key={x} aria-pressed={s.bigWin && Number(s.bigWinX) === x}
                onClick={() => set({ bigWin: true, bigWinX: x })} data-test={'auto-x-' + x}>{x}×</button>)}
            </div>
          </div>
          <div className="as-condition">
            <label><input type="checkbox" checked={s.balance} onChange={(e) => set({ balance: e.target.checked })} data-test="auto-balance" /> Balance falls below</label>
            <span className="as-money">$<input type="number" inputMode="decimal" min="0" step="0.01" value={s.minBalance}
              onChange={(e) => set({ balance: true, minBalance: e.target.value })} aria-label="Minimum balance" data-test="auto-balance-value" /></span>
          </div>
          <div className="as-condition">
            <label><input type="checkbox" checked={s.loss} onChange={(e) => set({ loss: e.target.checked })} data-test="auto-loss" /> Total loss reaches</label>
            <span className="as-money">$<input type="number" inputMode="decimal" min="0.01" step="0.01" value={s.maxLoss}
              onChange={(e) => set({ loss: true, maxLoss: e.target.value })} aria-label="Maximum loss" data-test="auto-loss-value" /></span>
          </div>
        </div>
        {error && <p className="as-error" role="alert">{error}</p>}
        <button type="button" className="as-start" onClick={submit} data-test="auto-start">
          Start {s.count === Infinity ? 'unlimited auto spin' : s.count + (s.count === 1 ? ' auto spin' : ' auto spins')}
        </button>
      </div>
    </div>, document.body);
}
