// Lock-screen copy for web push. Email and Slack keep their longer copy; delivery, tags and links stay unchanged.
const segmenter = new Intl.Segmenter('en-US', { granularity: 'grapheme' });
const graphemes = (s) => Array.from(segmenter.segment(String(s)), ({ segment }) => segment);
const length = (s) => graphemes(s).length;
const clean = (v) => String(v ?? '').replace(/\s+/gu, ' ').trim();
const money = (n) => (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const join = (...parts) => parts.filter(Boolean).join(' · ');

/** Cut a long name at a word boundary when possible, never in the middle of an emoji or accented character. */
export function shortPushName(value, max = 25) {
  const text = clean(value), chars = graphemes(text);
  if (chars.length <= max) return text;
  if (max <= 0) return '';
  let cut = chars.slice(0, max - 1).join('');
  if (chars[max - 1] !== ' ') {
    const boundary = cut.lastIndexOf(' ');
    if (boundary > 0 && length(cut.slice(0, boundary)) >= Math.ceil((max - 1) * 0.6)) cut = cut.slice(0, boundary);
  }
  cut = cut.replace(/[\s'’".,;:·\-–—&]+$/u, '');
  return cut + '…';
}

/** Fit a line by shortening only its names. Amounts and timers always stay whole. */
export function fitPush(make, names, max = 40) {
  const values = names.map(clean), sizes = values.map(length);
  const full = make(...values);
  if (length(full) <= max) return full;
  let budget = Math.max(0, max - length(make(...values.map(() => '\u0001'))) - values.length);
  const caps = values.map(() => 0);
  while (budget > 0) {
    let next = -1;
    for (let i = 0; i < values.length; i++) if (caps[i] < sizes[i] && (next < 0 || caps[i] < caps[next])) next = i;
    if (next < 0) break;
    caps[next]++; budget--;
  }
  return make(...values.map((v, i) => shortPushName(v, Math.max(caps[i], Math.min(4, sizes[i])))));
}

const title = (prefix, name, suffix = '') => prefix + shortPushName(name, Math.max(1, 25 - length(prefix) - length(suffix))) + suffix;

// Same rounding as hoursLeft() in slack.js, in compact lock-screen units.
function timer(f) {
  if (!f.deadline || f.left == null) return '';
  const ms = f.left;
  if (ms <= 0) return 'now';
  const h = ms / 3600000;
  if (h >= 1.5) return `${Math.round(h)}h left`;
  if (h >= 1) return '~1h left';
  return `${Math.max(1, Math.round(ms / 60000))}m left`;
}

const BJ = { bet: 'Put your chips down', insurance: 'Ace showing: insure or pass', play: 'Play your hand, partner' };
const SCUM = { lead: 'Lead with any set', play: 'Beat the pile or pass', tribute: 'Hand over your best cards', give: 'Pick cards to give back' };

export function pushTurn(f) {
  const body = (...parts) => join(...parts, timer(f));
  const at = (prefix, text) => ({ title: clean(f.table) ? title(prefix, f.table) : prefix.replace(/ · $/, ''), body: text });

  if (f.game === 'barn' && f.pick) {
    const mins = Math.max(1, Math.round((f.leftMs || 0) / 60e3));
    return { title: title('', f.from, ' waits on you'), body: fitPush((a, b) => `${a} v ${b} · ${mins}m till auto-pick`, [f.yours, f.bug]) };
  }
  if (f.game === 'barn' && f.go) {
    return { title: title('', f.from, ' took your duel'), body: 'Draw! 5m before your bugs go solo' };
  }
  if (f.game === 'barn' && f.squad) {
    const stake = f.stake > 0 ? `$${money(f.stake)} each` : '';
    return { title: title('', f.from, ' wants a duel'), body: join(stake, `Pick ${f.squad === 1 ? '1 bug' : `${f.squad} bugs`}`, '1 day left') };
  }
  if (f.game === 'barn') {
    return {
      title: title('', f.from, ' challenges you'),
      body: fitPush((a, b) => join(f.stake > 0 ? `$${money(f.stake)} duel` : 'Bug duel', `${a} v ${b}`, '1 day left'), [f.bug, f.yours]),
    };
  }

  switch (f.game) {
    case 'holdem':
      return at('Your move · ', body(f.toCall > 0 ? `Call $${money(f.toCall)}` : 'Check', `$${money(f.pot)} pot`));
    case 'bj':
      return at('Blackjack · ', body(BJ[f.phase] || 'Play your hand, partner'));
    case 'scum':
      return at('Scum · ', body(SCUM[f.phase] || 'Play your cards'));
    case 'colonia':
      return at('Colonia · ', body('March out, grab a mound'));
    case 'party': {
      const prefix = f.remind ? 'Last call · ' : null;
      if (f.phase === 'lobby') {
        const names = f.hereNames || [];
        const more = names.length > 1 ? ` +${names.length - 1}` : '';
        const count = ` (${f.here}/${f.of})`;
        const make = (mg, who) => body(mg, names.length ? who + more + count : f.here + '/' + f.of + ' here');
        return at(prefix || 'GFR lobby · ', fitPush(make, [f.mg || 'Mini game', names[0] || '']));
      }
      if (f.phase === 'minigame') {
        return at(prefix || 'Mini game · ', fitPush((mg) => f.fallback ? body(mg, 'play anytime') : body('Play ' + mg + ' solo'), [f.mg || 'mini game']));
      }
      return at(prefix || 'Your roll · ', body(`Roll for round ${f.round}`));
    }
    default:
      return at('Bichos · ', body('Aim, fire, run'));
  }
}

export function promptnessPush({ kind, streak, amount, unclaimed }, wheelStartDay) {
  if (kind === 'wheel') {
    return { title: 'Wheel spin unlocked 🎡', body: unclaimed > 1 ? `${unclaimed} spins waiting · ${streak}d streak` : `Spin the Wheel · ${streak}d streak` };
  }
  const amountText = `+$${money(amount)}`;
  return {
    title: amountText + (length(amountText + ' promptness bonus') <= 25 ? ' promptness bonus' : ' bonus'),
    body: streak >= wheelStartDay ? `${streak}d streak · Wheel spins unlocked` : `${streak}/${wheelStartDay} days to Wheel spins`,
  };
}
