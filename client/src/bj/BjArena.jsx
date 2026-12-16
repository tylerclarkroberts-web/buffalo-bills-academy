// v52: Hold'em-style oval felt for blackjack — seats with Bust avatars, Guntrad dealing (or the player who is the house).
import { useModes } from '../modes/Modes.jsx';
import { familyHandle } from '../modes/family.js';
import React, { useRef } from 'react';
import { Bust } from '../avatar/Bust.jsx';
import { SeatBuddy } from '../table/TableBug.jsx';
import { usePartnerHighFive } from '../table/HighFive.jsx';
import { usePlayerCard } from '../table/PlayerCard.jsx';
import { Card } from '../Card.jsx';
import { useSize } from '../ui.jsx';
import { Dealer, DealerPlate } from '../table/Dealer.jsx';
import { takeCards } from './useDealReveal.js';
import { KashTell } from './KashStage.jsx';

const money = (x) => (x == null ? '∞' : `$${Number(x).toLocaleString('en-US', { maximumFractionDigits: 2 })}`);

const GAP = 32; // degrees left open at the top for the dealer
function seatDeg(pos, N) {
  if (N <= 1) return 90;
  if (N === 2) return pos === 0 ? 90 : 270 - GAP - 10;
  const gap = N > 6 ? GAP - 6 : GAP;
  const span = 360 - 2 * gap;
  const k = (pos + Math.floor(N / 2)) % N;
  return 270 + gap + (span * (k + 0.5)) / N;
}

function HandCards({ cards, small, freshFrom, reduced }) {
  const prev = freshFrom || 0;
  return (
    <div className={`bj-cards ${small ? 'sm' : ''}`} data-test="bj-cards">
      {cards.map((c, i) => (
        <span key={i} className={`bj-c ${!reduced && i >= prev ? 'bj-in' : ''}`} style={{ '--d': '0ms' }} data-test={i >= prev ? 'bj-card-new' : 'bj-card'}>
          <Card card={c} faceDown={c == null} size={small ? 'sm' : 'md'} />
        </span>
      ))}
    </div>
  );
}

/** Continuous play: someone else's own game, as one card-free line (round, what's riding, last result). */
function LaneTag({ l, i }) {
  const what = l.phase === 'over' ? 'done' : l.bet > 0 ? `${money(l.bet)} in play` : 'betting';
  return (
    <span className={`bj-lane ${l.bet > 0 ? 'live' : ''}`} data-test={`bj-lane-${i}`}>
      <span>R{l.no} · {what}</span>{l.lastNet != null && <em className={l.lastNet > 0 ? 'up' : l.lastNet < 0 ? 'down' : ''}>last {l.lastNet > 0 ? '+' : l.lastNet < 0 ? '−' : '±'}{money(Math.abs(l.lastNet))}</em>}
    </span>
  );
}

/**
 * Oval arena: Guntrad + dealer hand at top; seats around the rail with Bust avatars.
 * `shown` from useDealReveal limits how many cards are painted. Tap calls onTap (speed).
 */
export function BjArena({
  v, dealerCards, dealerTotal, handsOf, turnSeat, fxFor, shown, dealing, onTap, reduced, onSit, bugPose, kashTell, now,
}) {
  const box = useRef(null);
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const { w, h } = useSize(box);
  const who = usePlayerCard();
  const highFive = usePartnerHighFive(v, !!dealing);
  const N = v.seats.length;
  const mySeat = v.mySeat >= 0 ? v.mySeat : 0;
  const tall = w && h ? w / h < 1.25 : false;
  const crowd = N > 6;
  const bust = Math.round(Math.max(28, Math.min(58, w / (tall ? (crowd ? 11 : 8.5) : (crowd ? 16 : 14)), h / (crowd ? 9 : 7))));
  const geo = tall
    ? (N > 6 ? { cx: 50, cy: 56, rx: 42, ry: 36, frx: 38, fry: 30 } : { cx: 50, cy: 55, rx: 40, ry: 34, frx: 37, fry: 29 })
    : { cx: 50, cy: 56, rx: 43, ry: 32, frx: 39, fry: 28 };
  const xy = (seat) => {
    const ang = (seatDeg((seat - mySeat + N) % N, N) * Math.PI) / 180;
    const x = geo.cx + geo.rx * Math.cos(ang);
    // Phones: a seat plate is ~110px wide and is centred on its spot, so the side seats poked out of the felt
    // (names cut off at the edge). Keep the plate inside; wide screens are untouched.
    const edge = w > 0 && w < 520 ? Math.min(30, (58 / w) * 100) : 0;
    return { x: edge ? Math.max(edge, Math.min(100 - edge, x)) : x, y: geo.cy + geo.ry * Math.sin(ang) };
  };
  // Guntrad deals unless a player is the house; then that player's bust stands in his spot.
  const playerHouse = v.house?.mode === 'player';
  const spotPct = tall ? 28 : 32;
  const houseBust = Math.round(Math.max(40, Math.min((h * spotPct) / 100 / 1.1 * 0.92, (w * 0.4) / 1.1)));
  const dShown = shown?.d ?? dealerCards.length;
  let visDealer = takeCards(dealerCards, dShown);
  // Hole stays down while the server still sends null, or during the one flip beat after reveal.
  // Once flipped (or showLast snapped), the real card shows — never stuck face-down.
  const waitingFlip = !!(shown && shown.hole && !shown.flipped);
  if (visDealer.length >= 2 && waitingFlip) {
    visDealer = visDealer.map((c, i) => (i === 1 ? null : c));
  }
  const dPrev = Math.max(0, dShown - 1);

  return (
    <div
      className={`bj-arena ${tall ? 'tall' : ''} ${crowd ? 'crowd' : ''} ${dealing ? 'dealing' : ''}`}
      ref={box}
      style={{ '--bust': `${bust}px` }}
      data-test="bj-arena"
      onPointerDown={(e) => { if (e.button === 0 && dealing) onTap?.(); }}
      role="presentation"
    >
      {w > 0 && (
        <>
          {playerHouse ? (
            /* A player is the house: they stand in Guntrad's spot behind the oval (same box, same layering). */
            <div
              className={`dealer-spot bj-house-spot ${dealing ? 'dealing' : ''} ${v.house.present ? 'present' : ''}`}
              data-test="bj-house-dealer"
              style={{ height: `${spotPct}%` }}
              title={`${v.house.name || 'The house'} (house)`}
            >
              {v.house.id ? (
                <SeatBuddy bug={v.house.bug} playerId={v.house.id} size={Math.round(houseBust * 0.5)} reduced={reduced} myAction={false} busy={!!dealing} pose={bugPose}>
                  <Bust id={v.house.id} avatar={v.house.avatar} size={houseBust} still={reduced} title={v.house.name || 'House'} />
                </SeatBuddy>
              ) : <span className="empty-chair" data-test="bj-house-empty" aria-hidden="true" />}
            </div>
          ) : (
            /* Same Guntrad as Hold'em: full dealer-spot behind the oval (face art untouched). */
            <div
              className={`dealer-spot ${dealing ? 'dealing' : ''}`}
              data-test="bj-guntrad"
              style={{ height: `${tall ? 28 : 32}%` }}
              title="Guntrad"
            >
              <Dealer still={reduced} />
            </div>
          )}

          <div
            className="bj-oval"
            style={{ left: `${geo.cx - geo.frx}%`, right: `${100 - geo.cx - geo.frx}%`, top: `${geo.cy - geo.fry}%`, bottom: `${100 - geo.cy - geo.fry}%` }}
            aria-hidden="true"
          >
            <div className="bj-oval-logo script">Buffalo Bill's</div>
          </div>
          {playerHouse ? (
            <div className="dl-plate bj-house-plate" style={{ top: `${geo.cy - geo.fry}%` }} data-test="bj-house-plate">
              <b>{v.house.id ? (v.house.name || 'The house') : 'House'} <i>{v.house.id ? (v.house.isMe ? (v.house.present ? 'you · dealing' : 'you · the house') : (v.house.present ? 'dealing now' : 'the house')) : 'to be picked'}</i></b>
            </div>
          ) : <DealerPlate style={{ top: `${geo.cy - geo.fry}%` }} />}

          <div className="bj-dealer-spot" style={{ top: `${geo.cy - geo.fry + (tall ? 6 : 5)}%` }} data-test="bj-dealer">
            <div className="bj-dealer-hand">
              <HandCards cards={visDealer} freshFrom={dPrev} reduced={reduced} />
              {visDealer.length > 0 && dealerTotal != null && dShown >= dealerCards.length && (
                <span className="bj-total" data-test="bj-dealer-total">{dealerTotal > 21 ? 'BUST' : dealerTotal}</span>
              )}
            </div>
            <div className="bj-house-meta">
              <span className="mono small">{v.house.mode === 'guntrad' ? 'Bank ∞' : `Bank ${money(v.house.bank)}`}</span>
              {v.continuous && <span className="mono small dim" data-test="bj-live">{Object.values(v.lanes || {}).filter((l) => l.bet > 0).length} live</span>}
              {!(v.continuous && v.mySeat < 0) && <span className="mono small dim" data-test="bj-deck">Deck {v.deckLeft}/52</span>}
            </div>
          </div>

          {v.seats.map((s, i) => {
            const p = xy(i);
            const hs = s ? handsOf(i) : [];
            const b = v.round?.bets?.[i];
            const res = fxFor(i);
            const av = s ? (s.avatar || v.avatars?.[s.id] || v.avatars?.[`seat:${i}`]) : null;
            return (
              <div
                key={i}
                className={`bj-rail ${s ? '' : 'empty'} ${s?.me ? 'me' : ''} ${turnSeat === i ? 'turn' : ''}`}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                data-test={s ? `bj-seat-${i}` : `bj-open-${i}`}
                {...(s && !s.me && !s.bot ? who.seat(s.id, s.name) : {})}
              >
                {s ? (
                  <>
                    <SeatBuddy bug={s.bug} highFive={s.me && highFive} playerId={s.id || `bj-seat-${i}`} size={Math.round(bust * 0.52)} reduced={reduced} myAction={!!(s.me && turnSeat === i)} busy={!!dealing} pose={bugPose}>
                      <Bust id={s.id || `bj-seat-${i}`} avatar={av} size={bust} state={turnSeat === i ? 'toact' : ''} still={reduced} title={handle(s.name)} />
                    </SeatBuddy>
                    <div className="bj-pill">
                      <b>{s.bot ? '🤖 ' : ''}{handle(s.name)}</b>
                      <span className="mono">{money(s.chips)}</span>
                    </div>
                    <div className="bj-hands">
                      {hs.map((h) => {
                        const n = shown?.hands?.[h.i] ?? h.cards.length;
                        const cards = takeCards(h.cards, n);
                        const out = h.res?.out || (h.bust ? 'bust' : h.bj ? 'blackjack' : h.surrendered ? 'surrender' : null);
                        const fresh = Math.max(0, n - 1);
                        return (
                          <div
                            key={h.i}
                            className={`bj-hand ${v.round?.phase === 'play' && v.round.turn === h.i ? 'act' : ''} ${h.bust || out === 'bust' ? 'bust' : ''} ${out === 'blackjack' ? 'bj' : ''} ${h.doubled ? 'dbl' : ''} ${h.split ? 'split' : ''}`}
                            data-test="bj-hand"
                          >
                            <HandCards cards={cards} small freshFrom={fresh} reduced={reduced} />
                            <div className="bj-hand-f">
                              {hs.length > 1 && v.round?.phase === 'play' && v.round.turn === h.i && <span className="bj-hand-now" data-test="bj-hand-now">This hand</span>}
                              <span className="bj-bet">{money(h.bet)}</span>
                              {h.total != null && n >= h.cards.length && <span className="bj-tot">{h.total}</span>}
                              {out && n >= h.cards.length && <span className={`bj-stamp ${out}`} data-test={`bj-out-${out}`}>{out === 'blackjack' ? 'BLACKJACK' : out.toUpperCase()}</span>}
                            </div>
                          </div>
                        );
                      })}
                      {!hs.length && b && !b.out && <span className="bj-bet big" data-test="bj-betchip">{money(b.bet)}</span>}
                      {b?.out && <span className="small dim">sitting out</span>}
                      {v.houseWatch?.[i] ? (
                        <div className="bj-house-watch" data-test={`bj-house-watch-${i}`}>
                          {(v.houseWatch[i].hands || []).map((h) => (
                            <HandCards key={h.i} cards={h.cards} small reduced={reduced} />
                          ))}
                          {(v.houseWatch[i].dealer || []).length > 0 && <HandCards cards={v.houseWatch[i].dealer} small reduced={reduced} />}
                        </div>
                      ) : v.continuous && !s.me && v.lanes?.[i] ? <LaneTag l={v.lanes[i]} i={i} /> : null}
                    </div>
                    {res.length > 0 && (
                      <div className="bj-pay" aria-live="polite">
                        {res.map((x, k) => (
                          <span key={k} className={`bj-float ${x.net > 0 ? 'up' : x.net < 0 ? 'down' : ''}`} style={{ '--d': `${k * 150}ms` }}>
                            {x.net > 0 ? `+${money(x.net)}` : x.net < 0 ? `−${money(-x.net)}` : 'push'}
                          </span>
                        ))}
                      </div>
                    )}
                    <KashTell tell={kashTell} seat={i} now={now} />
                  </>
                ) : (
                  <button
                    type="button"
                    className="bj-open"
                    data-test={`bj-open-seat-${i}`}
                    onClick={(e) => { e.stopPropagation(); onSit?.(); }}
                    disabled={!onSit}
                  >
                    <span className="empty-chair" aria-hidden="true" />
                    Open
                  </button>
                )}
              </div>
            );
          })}

          {dealing && !reduced && (
            <div className="bj-pace" data-test="bj-pace">Tap to speed</div>
          )}
          {who.card}
        </>
      )}
    </div>
  );
}
