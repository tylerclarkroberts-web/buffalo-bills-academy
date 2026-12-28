// Lyle C. Vance — Inter-Shaft Monorail Syndicate.
// Tasteful vintage-editorial bond offering in the Shell banner row + single-screen prospectus modal.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, refreshSession } from '../api.js';
import { reducedMotion } from '../themes/store.js';
import './monorail.css';

const money = (n) => '$' + Number(n || 0).toLocaleString('en-US', {
  minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2,
  maximumFractionDigits: 2,
});
const cents = (n) => Math.round(Number(n) * 100) / 100;
const sessionKey = (id) => `bba.mr.hide.${id}`;
const fledAckKey = (id) => `bba.mr.fled.ack.${id}`;

function getStored(store, k) { try { return store.getItem(k) === '1'; } catch { return false; } }
function setStored(store, k) { try { store.setItem(k, '1'); } catch { /* private mode */ } }

function RailIcon() {
  return (
    <svg className="mr-ico" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M2 19h24M6 19v5M22 19v5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M4 15c0-3.5 3-6 7.5-6H22c2 0 3.5 1.8 3.5 4v2H4z" fill="currentColor" />
      <rect x="8" y="11" width="4" height="2.4" rx="1" fill="#170812" />
      <rect x="14" y="11" width="4" height="2.4" rx="1" fill="#170812" />
      <rect x="20" y="11" width="2.8" height="2.4" rx="1" fill="#170812" />
    </svg>
  );
}

function BlueprintSvg({ clearing }) {
  return (
    <div className={`mr-blueprint${clearing ? ' mr-clearing' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 460 56" fill="none">
        <line x1="8" y1="42" x2="452" y2="42" stroke="#7fb3d5" strokeWidth="2" />
        <line x1="8" y1="46" x2="452" y2="46" stroke="#7fb3d5" strokeWidth="1" strokeDasharray="4 4" opacity=".6" />
        {[46, 136, 230, 324, 414].map((x) => (
          <path key={x} d={`M${x} 42v12M${x - 7} 54h14`} stroke="#7fb3d5" strokeWidth="1.5" opacity=".7" />
        ))}
        <g className="mr-train">
          <path d="M138 38c0-9 8-16 20-16h126c14 0 24 7 26 16H138z" fill="#e8f4fc" stroke="#7fb3d5" strokeWidth="1.5" />
          <path d="M148 34h152" stroke="#173047" strokeWidth="1.5" />
          {[164, 188, 212, 236, 260].map((x) => (
            <rect key={x} x={x} y="26" width="16" height="5.5" rx="2" fill="#173047" />
          ))}
          <circle cx="295" cy="30" r="2.6" fill="#f2c65a" />
        </g>
        <text x="10" y="13" fill="#9bc7e6" fontSize="8.5" fontFamily="monospace" letterSpacing="1.4">
          SHAFT 1  ━━►  OGDENVILLE  ━━►  NORTH HAVERBROOK
        </text>
        <text x="450" y="13" textAnchor="end" fill="#f2c65a" fontSize="8.5" fontFamily="monospace" letterSpacing="1.1">
          SCALE 1:3X
        </text>
      </svg>
    </div>
  );
}

function FledArt() {
  return (
    <div className="mr-fled-art" aria-hidden="true">
      <svg viewBox="0 0 460 70" fill="none">
        <line x1="10" y1="54" x2="450" y2="54" stroke="#5c2140" strokeWidth="2" />
        <path d="M24 54L64 38L104 54" stroke="#3a1027" strokeWidth="1.5" />
        <path d="M350 48c0-6 5-10 12-10h54c8 0 14 4 16 10H350z" fill="#2b1725" stroke="#b9919f" strokeWidth="1.2" />
        <circle cx="356" cy="44" r="3" fill="#e3324b" />
        <circle cx="356" cy="44" r="7" fill="#e3324b" opacity=".24" />
        <path d="M282 44h60M298 40h38M312 48h28" stroke="#ff6f7d" strokeWidth="1.2" strokeDasharray="5 4" opacity=".6" />
        <g transform="translate(180 24)">
          <rect x="0" y="8" width="42" height="26" rx="3" fill="#8a611c" stroke="#f2c65a" strokeWidth="1.4" />
          <path d="M13 8V4a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v4" stroke="#f2c65a" strokeWidth="1.5" />
          <text x="21" y="25" textAnchor="middle" fill="#fbf4ea" fontSize="9.5" fontFamily="Georgia, serif" fontWeight="700">L.C.V.</text>
          <path d="M34 11l10-6M36 16l11-2" stroke="#6be38f" strokeWidth="2" strokeLinecap="round" />
        </g>
        <text x="14" y="16" fill="#b9919f" fontSize="8.5" fontFamily="monospace" letterSpacing="1.3">
          4:15 EXPRESS · DEPARTED · NO FORWARDING ADDRESS
        </text>
      </svg>
    </div>
  );
}

function ProspectusModal({ onClose, onAckFled }) {
  const still = useMemo(() => reducedMotion(), []);
  const ref = useRef(null);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [amountStr, setAmountStr] = useState('');
  const [phase, setPhase] = useState('form'); // form | clearing | payout | rugpull
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');

  const load = async () => {
    setLoading(true); setErr('');
    try {
      const st = await api('GET', '/monorail');
      setStatus(st);
      if (st.fled) {
        setPhase('rugpull');
      } else {
        setPhase('form');
        const suggested = st.testOpen ? Math.min(st.testMax, 1000) : st.foundingMin;
        setAmountStr(suggested ? String(suggested) : '');
      }
    } catch (e) {
      setErr(e.message || 'Could not load prospectus.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    ref.current?.focus();
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);

  const parsed = Number(amountStr);
  const validNum = Number.isFinite(parsed) && parsed > 0;
  const amount = validNum ? cents(parsed) : 0;

  const tierInfo = useMemo(() => {
    if (!status || status.fled || !validNum) return null;
    if (amount > status.bankroll) return { kind: 'err', text: `Exceeds your liquid vault (${money(status.bankroll)}).` };
    if (amount < status.testMin) return { kind: 'err', text: `Minimum bond subscription is ${money(status.testMin)}.` };
    if (amount >= status.foundingMin) {
      return {
        kind: 'founding',
        text: `Founding Syndicate Series B — projected 3× maturity: ${money(cents(amount * 3))}.`,
      };
    }
    if (status.testOpen && amount <= status.testMax) {
      return {
        kind: 'test',
        text: `Phase I Test Lot — pays 3× (${money(cents(amount * 3))}) directly to your vault.`,
      };
    }
    if (!status.testOpen) {
      return {
        kind: 'warn',
        text: `Phase I water-testing is closed. Series B starts at ${money(status.foundingMin)} (40% of your vault).`,
      };
    }
    return {
      kind: 'warn',
      text: `Between tiers: test with ${money(status.testMin)}–${money(status.testMax)}, or subscribe ${money(status.foundingMin)}+ for Series B.`,
    };
  }, [status, validNum, amount]);

  const presets = useMemo(() => {
    if (!status || status.fled) return [];
    const list = [];
    if (status.testOpen) {
      if (status.testMax >= 500 && status.testMax !== 500) {
        list.push({ label: money(500), sub: 'Phase I Test', value: 500 });
      }
      list.push({ label: money(status.testMax), sub: 'Max Test', value: status.testMax });
    }
    const ratios = [
      [0.40, '40% · Series B'],
      [0.60, '60% · Series B'],
      [0.80, '80% · Series B'],
      [1.00, 'All-In · 3×'],
    ];
    for (const [r, sub] of ratios) {
      const val = r === 1 ? cents(status.bankroll) : Math.max(status.foundingMin, cents(status.bankroll * r));
      if (val <= status.bankroll && !list.some((x) => Math.abs(x.value - val) < 1)) {
        list.push({ label: money(val), sub, value: val });
      }
    }
    return list;
  }, [status]);

  const submit = async (e) => {
    e.preventDefault();
    if (!tierInfo || (tierInfo.kind !== 'test' && tierInfo.kind !== 'founding')) return;
    setErr('');
    setPhase('clearing');
    const started = Date.now();
    try {
      const res = await api('POST', '/monorail/invest', { amount });
      const delay = still ? 0 : Math.max(0, 1450 - (Date.now() - started));
      if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      setResult(res);
      setStatus(res.status);
      await refreshSession();
      if (res.outcome === 'rugpull') {
        setPhase('rugpull');
      } else {
        setPhase('payout');
      }
    } catch (ex) {
      setErr(ex.message || 'Bond subscription could not be cleared.');
      setPhase('form');
    }
  };

  const handleClose = () => {
    if (status?.fled) onAckFled?.();
    onClose();
  };

  return (
    <div className="mr-backdrop" onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}>
      <div className="mr-sheet" ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="mr-title" data-test="monorail-modal">
        <button type="button" className="mr-close" aria-label="Close prospectus" onClick={handleClose}>&times;</button>
        <div className="mr-head">
          <div>
            <p className="mr-kick">Inter-Shaft Monorail Syndicate · Series 1904</p>
            <h2 id="mr-title" className="mr-title">Lyle C. Vance&rsquo;s 3&times; Monorail Bond</h2>
            <p className="mr-sub">Private Municipal Steel-Backed Offering · Guaranteed Triple Return</p>
          </div>
          {status?.vip && !status.fled && <span className="mr-vip">Platinum Invite</span>}
        </div>

        {loading ? (
          <div className="mr-clearing-box"><p>Unfolding prospectus&hellip;</p></div>
        ) : phase === 'clearing' ? (
          <>
            <BlueprintSvg clearing />
            <div className="mr-clearing-box" data-test="monorail-clearing">
              <p>Wiring {money(amount)} &amp; stamping your Series 1904 steel-backed bond&hellip;</p>
            </div>
          </>
        ) : phase === 'rugpull' || status?.fled ? (
          <div className="mr-result" data-test="monorail-rugpull">
            <FledArt />
            <span className="mr-stamp void">VOID &mdash; Gone to North Haverbrook</span>
            <div className="mr-telegram">
              <b>DEAR VALUED SYNDICATE PARTNER &mdash;</b> Thank you for funding the North Haverbrook Express.
              I have taken the 4:15 out of town with your <b>{money(result?.staked || status?.stolen)}</b>.
              The tracks were mostly painted balsa wood. Please retain Certificate{' '}
              <b>{result?.certificateNo || status?.certificateNo}</b> as a complimentary keepsake.
              <span className="mr-signoff">&mdash; Lyle C. Vance, Managing Promoter (No Forwarding Address)</span>
            </div>
            <div className="mr-stats">
              <div className="mr-stat"><span>Bond Certificate</span><b>{result?.certificateNo || status?.certificateNo}</b></div>
              <div className="mr-stat"><span>Appropriated</span><b>{money(result?.staked || status?.stolen)}</b></div>
              <div className="mr-stat"><span>Vault Remaining</span><b>{money(status?.bankroll)}</b></div>
            </div>
            <div className="mr-foot">
              <span>Status: Permanently departed. No further subscriptions accepted.</span>
              <button type="button" className="mr-submit" data-test="monorail-close-void" onClick={handleClose}>Frame &amp; Close</button>
            </div>
          </div>
        ) : phase === 'payout' && result ? (
          <div className="mr-result" data-test="monorail-payout">
            <BlueprintSvg clearing={false} />
            <span className="mr-stamp">Wire Cleared &middot; Paid 3&times;</span>
            <p className="mr-pitch">
              {status?.testOpen
                ? 'Smooth as greased rails. Your 3× maturity just landed in your vault. Test one more small lot if you like — or step straight into Founding Syndicate Series B.'
                : 'That wraps Phase I water-testing. You saw the steel and you saw the wire clear. Founding Syndicate Series B is now open for serious capital.'}
            </p>
            <div className="mr-stats">
              <div className="mr-stat"><span>Staked</span><b>{money(result.staked)}</b></div>
              <div className="mr-stat mr-proj"><span>Wired (3&times;)</span><b>+{money(result.payout)}</b></div>
              <div className="mr-stat"><span>New Vault</span><b>{money(result.bankroll)}</b></div>
            </div>
            <div className="mr-foot">
              <span>Net profit credited to ledger: +{money(result.net)}</span>
              <button
                type="button"
                className="mr-submit"
                data-test="monorail-continue"
                onClick={() => {
                  setPhase('form');
                  const next = status?.testOpen ? Math.min(status.testMax, 1000) : status?.foundingMin;
                  setAmountStr(next ? String(next) : '');
                }}
              >
                {status?.testOpen ? 'Back to Prospectus' : 'View Series B Tranche'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} data-test="monorail-form">
            <BlueprintSvg clearing={false} />
            <p className="mr-pitch">
              {status?.testOpen
                ? 'Skeptical? Good — smart money always checks the steel first. Test the waters with a small stake, watch the 3× wire hit your vault, then join the Founding Syndicate.'
                : 'You saw the steel and you saw the wire clear. Phase I water-testing is closed — Founding Syndicate Series B is open for serious capital only (40%+ of your vault).'}
            </p>
            <div className="mr-stats">
              <div className="mr-stat"><span>Your Vault</span><b>{money(status?.bankroll)}</b></div>
              <div className="mr-stat">
                <span>{status?.testOpen ? 'Phase I Test Cap' : 'Series B Minimum'}</span>
                <b>{status?.testOpen ? money(status.testMax) : money(status?.foundingMin)}</b>
              </div>
              <div className="mr-stat mr-proj">
                <span>Projected 3&times;</span>
                <b>{validNum ? money(cents(amount * 3)) : '—'}</b>
              </div>
            </div>

            <div className="mr-presets" role="group" aria-label="Suggested bond amounts">
              {presets.map((p) => (
                <button
                  key={p.sub + p.value}
                  type="button"
                  className={`mr-chip${Math.abs(amount - p.value) < 0.01 ? ' on' : ''}`}
                  data-test={`monorail-preset-${p.sub.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                  onClick={() => { setAmountStr(String(p.value)); setErr(''); }}
                >
                  <span>{p.label}</span>
                  <small>{p.sub}</small>
                </button>
              ))}
            </div>

            <div className="mr-form-row">
              <label className="mr-input-wrap" aria-label="Investment amount in dollars">
                <span>$</span>
                <input
                  className="mr-input"
                  data-test="monorail-amount"
                  type="number"
                  inputMode="decimal"
                  min={status?.testMin || 100}
                  max={status?.bankroll || undefined}
                  step="any"
                  value={amountStr}
                  onChange={(e) => { setAmountStr(e.target.value); setErr(''); }}
                  placeholder="Enter stake"
                />
              </label>
              <button
                type="submit"
                className="mr-submit"
                data-test="monorail-submit"
                disabled={!tierInfo || (tierInfo.kind !== 'test' && tierInfo.kind !== 'founding')}
              >
                Subscribe {validNum ? money(amount) : ''}
              </button>
            </div>

            {tierInfo && (
              <p className={`mr-hint ${tierInfo.kind === 'err' ? 'mr-err' : tierInfo.kind === 'warn' ? 'warn' : 'ok'}`} data-test="monorail-hint">
                {tierInfo.text}
              </p>
            )}
            {err && <p className="mr-err" role="alert" data-test="monorail-err">{err}</p>}
            <div className="mr-foot">
              <span>{status?.testOpen ? `Test lots used: ${status.testsUsed}/${status.testsMax}` : 'Phase I closed · Series B Founding Syndicate'}</span>
              <span>Play money · Audited ledger</span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function MonorailHost({ me, blocked }) {
  const mr = me?.monorail;
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [fledAck, setFledAck] = useState(false);

  useEffect(() => {
    if (!me?.id) return;
    setHidden(getStored(sessionStorage, sessionKey(me.id)));
    setFledAck(getStored(localStorage, fledAckKey(me.id)));
  }, [me?.id]);

  if (!me || !mr || !mr.eligible) return null;

  const showBanner = !blocked && (mr.fled ? !fledAck : !hidden);
  const dismissOffer = () => { setStored(sessionStorage, sessionKey(me.id)); setHidden(true); };
  const ackFled = () => { setStored(localStorage, fledAckKey(me.id)); setFledAck(true); };

  return (
    <>
      {showBanner && (
        <div
          className={`evo-news-banner mr-banner${mr.fled ? ' mr-fled' : ''}`}
          role="status"
          data-test={mr.fled ? 'monorail-fled-banner' : 'monorail-banner'}
        >
          <RailIcon />
          <p>
            {mr.fled ? (
              <><b>Monorail Update:</b> Lyle C. Vance has departed for North Haverbrook with your {money(mr.stolen)}. Bond {mr.certificateNo} is VOID.</>
            ) : mr.vip ? (
              <><b>Lyle C. Vance (Platinum Invite):</b> Private 3&times; Inter-Shaft Monorail Bond. Test small first &mdash; watch it triple.</>
            ) : (
              <><b>Lyle C. Vance:</b> Inter-Shaft Monorail Syndicate &mdash; 3&times; Municipal Bond Offering.</>
            )}
          </p>
          <button type="button" className="btn small" data-test="monorail-open" onClick={() => setOpen(true)}>
            {mr.fled ? 'View Receipt' : 'Inspect Prospectus'}
          </button>
          <button
            type="button"
            className="mr-dismiss"
            aria-label="Dismiss monorail notice"
            data-test="monorail-dismiss"
            onClick={mr.fled ? ackFled : dismissOffer}
          >
            &times;
          </button>
        </div>
      )}
      {open && <ProspectusModal onClose={() => setOpen(false)} onAckFled={ackFled} />}
    </>
  );
}
