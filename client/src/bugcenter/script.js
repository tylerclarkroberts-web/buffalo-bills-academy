// v75: what Nurse Hikari (蛍野ヒカリ) says. All Japanese on screen; the English is the optional 訳 subtitle.
import { TYPES, LIVE_TYPES, typeOf } from '../../../server/engine/bug-types.js';
export const NURSE = { ja: '蛍野ヒカリ', kana: 'ほたるの ひかり', en: 'Nurse Hikari Hotaruno' };
const L = (ja, en, extra = {}) => ({ ja, en, ...extra });

/** Lines before the yes/no question (the last one carries `ask: true`), from the barn view's pen. */
export function greeting(pen) {
  const out = [L('こんにちは！バグセンターへようこそ♡', 'Hello! Welcome to the Bug Center ♡'), L('わたしはナースのヒカリです。', "I'm Nurse Hikari.")];
  if (!pen) return [...out, L('あら？あなたのバグがいませんね。鉱山で卵を探してみてくださいね♪', "Oh? You don't have a bug. Try looking for an egg in the mines ♪", { end: true })];
  if (pen.stage === 'egg') return [...out, L('卵ちゃんは元気いっぱいですよ。あたためてあげてね♡', 'Your egg is perfectly healthy. Keep it warm ♡', { end: true })];
  if (pen.stage === 'dead') return [...out, L('……ごめんなさい。この子は、もう……', "...I'm so sorry. This one is already...", { end: true })];
  const n = pen.name;
  // It drank purple acid (server/barn.js, evolution). No question at the end: nobody is asked.
  // The money and surgery lines are always shown in English too (`both`), whatever the 訳 button says. Before the surgery
  // nothing says what it will do: the bug is dying, that is all.
  if (pen.sick) return [...out, L(`あら……${n}ちゃん、むらさき色ですね。`, `Oh dear... ${n} is purple. It is dying.`, { both: true }), L('これは……わたしの手には負えません。', 'This is... more than I can treat.', { both: true }),
    L('少々お待ちください。電話をします。', 'One moment, please. I need to make a call.', { call: true, both: true })];
  // It left with the specialist (server/barn.js, rebuild). He is paid in parts: the last line asks which bug, or says it will be money.
  if (pen.taken) return [...out, L('あら……チケットですね。', 'Oh... a ticket.', { both: true }), L(`${n}ちゃんは、あの方がお預かりしています。`, `That person has ${n}. It needs surgery.`, { both: true }),
    ...(pen.donors?.length ? [L('お金は、いらないそうです。部品が……いるそうです。', 'He does not want money. He wants... parts.', { both: true }), L('どの子を、渡しますか？', 'Which one will you hand over?', { pick: true, both: true })]
      : [L('部品になる子がいないので……お金でいいそうです。半分。', 'With nobody to use for parts... he will take money. Half.', { call: true, both: true })])];
  if (pen.fainted) {
    const eyes = L(`あら……${n}ちゃん、目がぐるぐるですね。`, `Oh dear... ${n}'s eyes are all swirly.`);
    // Free once it has rested an hour since fainting; before that the nurse offers the paid shortcut (`pay` rides on the question).
    if (pen.recoverMs > 0) {
      const m = Math.ceil(pen.recoverMs / 60000);
      return [...out, eyes, L(`あと${m}分休んだら、無料で治療できますよ。`, `After another ${m} minute${m === 1 ? '' : 's'} of rest, I can treat ${n} for free.`),
        L(`お急ぎなら、$${pen.healCost}で今すぐ元気にできますよ。どうしますか？`, `In a hurry? For $${pen.healCost} I can have it up right now. Shall I?`, { ask: true, pay: true })];
    }
    return [...out, eyes, L('あなたのバグを元気にしますね！', "I'll get your bug back on its feet!", { ask: true })];
  }
  // a fight's damage stays on a bug now (server/barn.js keepHealth): standing but hurt, she patches it up free
  if (pen.hurt && pen.health > 0 && pen.health < 100) return [...out, L(`あら、${n}ちゃん、ちょっとボロボロですね。`, `Oh, ${n} is a little banged up.`), L('すぐに手当てしましょうか？', 'Shall I patch it up?', { ask: true })];
  return [...out, L(`${n}ちゃんはもう元気いっぱいですね！`, `${n} is already full of energy!`), L('念のため、診ておきましょうか？', 'Shall I give it a quick check-up, just in case?', { ask: true })];
}
export const WAIT = L('少々お待ちください♪', 'Just a moment, please ♪');

/** The ordinary heal button vs the specialist's last-panel confirm/decline. Used by BugCenter so a stale tab cannot evolve. */
export function healRequest(pen, { pay = false, specialist = false, decline = false, donor, quote } = {}) {
  if (decline) return { bug: pen?.id, declineEvolve: true };
  if (specialist) return { bug: pen?.id, confirmEvolve: true, ...(donor ? { donor } : {}), ...(typeof quote === 'number' ? { quote } : {}) };
  return { bug: pen?.id, mode: 'heal', ...(pay ? { pay: true } : {}) };
}

/**
 * Who Nurse Hikari talks about first: a sick or collected bug always wins (they need her now). Otherwise a pending
 * evoNews recap, then the usual greeting for the partner or a fainted bug.
 */
export function greetingFor(view) {
  const bugs = view?.stable?.bugs || [];
  const active = bugs.find((bug) => bug.sick) || bugs.find((bug) => bug.taken) || bugs.find((bug) => bug.fainted) || bugs.find((bug) => bug.hurt && bug.stage === 'creature') || view?.pen || null;
  if (active?.sick || active?.taken) return { kind: 'care', pen: active, lines: greeting(active) };
  if (view?.evoNews) return { kind: 'news', pen: active, news: view.evoNews, lines: newsGreeting(view.evoNews) };
  return { kind: 'care', pen: active, lines: greeting(active) };
}

/** Nurse Hikari's one-time recap of a Stage II rebuild the owner thought was a death. English always shows (`both`). */
export function newsGreeting(news) {
  const n = news?.name || 'Empusa';
  const both = { both: true };
  return [
    L('こんにちは！バグセンターへようこそ♡', 'Hello! Welcome to the Bug Center ♡', both),
    L('わたしはナースのヒカリです。', "I'm Nurse Hikari.", both),
    L(`あ！戻ってきてくれて、よかった。${n}ちゃんのことで、大事なお知らせがあるんです…`, `Oh! I'm so glad you came back. I have important news about ${n}...`, both),
    L('さっき、あの方がいらしたとき、全部があっという間で…', 'Earlier, when the specialist came through, everything happened so fast...', both),
    L('カーテンの向こうの記録と、領収書の控えを、お見せするの、わすれてしまって。', 'I realized I forgot to show you the file from behind the curtain — and the copy of the receipt.', both),
    L('いなくなっちゃったって、思ってましたよね？', "You thought she didn't make it, didn't you?", both),
    L('あら、そんなことないですよ！ちゃんと生きてます。', "Oh dear, no! She's very much alive.", both),
    L('ほら——待合室で待っているあいだに、何があったか、お見せしますね…', 'Here — let me show you what happened while you were waiting out front...', { ...both, call: true }),
  ];
}

export function newsAfter(news) {
  const n = news?.name || 'Empusa';
  const both = { both: true };
  return [
    L('ね？いなくなったわけじゃなくて——ちょっと、おもくなっただけ。', 'See? Not gone at all — just... heavier.', both),
    L('それに、ほとんど鉄です。いまは。', 'And mostly iron now.', both),
    L('カーテンのことは、ほかの方には、ないしょですよ♡', "Please don't mention the curtain to the others ♡", { ...both, end: true }),
  ];
}

/** Shape the recap payload so Receipt and Reveal can replay the original Stage II visit without calling evolve(). */
export function newsAsEvolved(news) {
  if (!news) return null;
  return {
    id: news.id, name: news.name, species: news.species, botched: news.botched || null, stage: news.stage ?? 1, copy: true,
    capBefore: 9, // the cap when this surgery happened
    levelBefore: news.levelBefore, levelAfter: news.levelAfter, bill: news.bill ? { ...news.bill } : undefined,
  };
}

/** STEEZE only: a cheeky wink after the ordinary heal lines. One is picked at random. */
export const STEEZE_WHO = { ja: 'スティーズ', en: 'STEEZE' };
export const STEEZE_AFTERCARE = [
  L('あの……すっかり元気です。念入りに、です。', "He's... all patched up. Thoroughly."),
  L('そんな目で見ないでください。とても手のかかる処置でしたから。', "Don't look at me like that. It was a very involved procedure."),
  L('かみ、ちょっと……治療に、熱が入っちゃいました。', 'My hair is a little... The procedure got rather involved.'),
  L('バイタルは、とても順調です。詳しくは聞かないでくださいね。', 'His vitals are excellent. Extremely. Please don\'t ask.'),
  L('落ち着いて、ナース。帽子が曲がってるぞ。', "Easy, Nurse. Your cap's on crooked.", { who: 'steeze' }),
  L('心配はいらなかった。そちらこそ、大丈夫か？', 'I was never in any danger. You, on the other hand...', { who: 'steeze' }),
];
export function isSteezePatient(pen) {
  return pen?.species === 'steeze';
}
export function steezeAftercare(rand = Math.random) {
  const i = Math.floor(rand() * STEEZE_AFTERCARE.length) % STEEZE_AFTERCARE.length;
  return STEEZE_AFTERCARE[i];
}
function withSteezeWink(lines, patients, rand = Math.random) {
  const list = Array.isArray(patients) ? patients : [patients];
  if (!list.some(isSteezePatient)) return lines;
  const out = lines.slice();
  const end = out.at(-1)?.end ? out.pop() : null;
  out.push(steezeAftercare(rand));
  if (end) out.push(end);
  return out;
}

export function done(pen, healed, cost = 0, rand = Math.random) {
  const n = pen?.name || '';
  return withSteezeWink([healed ? L(`お待たせしました！${n}ちゃんはすっかり元気になりました！`, `Thank you for waiting! ${n} is fully healed!`) : L(`ばっちり元気です！${n}ちゃん、えらいですね♪`, `Perfectly healthy! Good job, ${n} ♪`),
    cost ? L(`お代は $${cost} です。ありがとうございます♪`, `That comes to $${cost}. Thank you ♪`) : L('お代はいりませんよ。', "There's no charge."), L('またいつでも来てくださいね♡', 'Come back any time ♡', { end: true })], pen, rand);
}
/** The specialist's visit, one still panel at a time. Nobody speaks. */
export const PANELS = [L('ドアが、ひとりでに開いた。', 'The door opened by itself.'), L('だれかが立っている。', 'Someone is standing there.'),
  L('道具。たくさんの道具。', 'Tools. A great many tools.'), L('カーテンの向こうで、音がする。', 'Noises, behind the curtain.')];
/** The second visit skips the door: he is already in. `art` is which of the four pictures goes with each line. */
export const PANELS2 = [L('道具。前より、多い。', 'Tools. More than last time.', { art: 2 }), L('カーテンの向こうで、音がする。長いあいだ。', 'Noises, behind the curtain. For a long while.', { art: 3 })];
export const PICK = { warn: L('渡した子は、戻ってきません。', 'The one you hand over does not come back.'), not: L('やめておく', 'Not now') };
/** The receipt is in both languages whatever the 訳 button says: it is the only place the cost is stated. */
export const RECEIPT = { title: L('領収書', 'Receipt'), copy: L('控え', 'Copy · Already paid'), arm: L('腕 ×1', 'Arm (1)'), labour: L('技術料', 'Labour'), hush: L('口止め料', 'Not asking questions'),
  wrong: L('部品ちがい', 'Wrong part'), free: L('無料', 'no charge'), parts: L('部品', 'Parts'), included: L('込み', 'included'), body: L('ボディ ×1', 'Body (1)'), total: L('合計', 'Total'), had: L('お預かり', 'You had'), left: L('残高', 'You have'), foot: L('返品不可', 'No returns.') };
export const BACK = (n) => L(`${n}ちゃんが帰ってきた。`, `${n} is back.`);
/** What else is wrong with a botched bug (server/engine/bout.js, QUIRKS), as the nurse puts it. */
const QUIRK_LINE = {
  lazy: L('それと……とても、ねむそうです。ずっと。', 'Also... it seems very sleepy. Permanently.', { both: true }),
  berserk: L('それと……カーテンをかみました。あの方も。', 'Also... it bit the curtain. And that person.', { both: true }),
  haywire: L('それと……腕が、勝手に動きます。', 'Also... the arm moves on its own.', { both: true }),
  polite: L('それと……わたしに、おじぎをしました。二回。', 'Also... it bowed to me. Twice.', { both: true }),
  salaried: L('それと……勤務時間を、聞かれました。', 'Also... it asked about its hours.', { both: true }),
  squeamish: L('それと……トレーを見て、たおれました。', 'Also... it saw the tray and fainted.', { both: true }),
};
/** What the nurse says once the curtain is open. */
export function after(evolved) {
  const n = evolved.name;
  if (evolved.stage === 2) return [...(evolved.botched ? [L(`あら……${n}ちゃん、自分を人間だと思っています。`, `Oh... ${n} believes it is a person.`, { both: true }), ...(QUIRK_LINE[evolved.botched] ? [QUIRK_LINE[evolved.botched]] : []), L('でも、元気ですよ♡', 'But it is healthy ♡', { both: true })]
    : [L(`${n}ちゃんは……大きくなりましたね。`, `${n} has... grown.`, { both: true })]),
  ...(evolved.donor ? [L(`${evolved.donor.name}ちゃんのことは……聞かないでくださいね♡`, `Please do not ask me about ${evolved.donor.name} ♡`, { both: true })] : []), L('お大事に♡', 'Take care ♡', { end: true, both: true })];
  return [...(evolved.botched ? [L(`あら……${n}ちゃんの腕、逆ですね。`, `Oh... ${n}'s arm is on backwards.`, { both: true }), ...(QUIRK_LINE[evolved.botched] ? [QUIRK_LINE[evolved.botched]] : []), L('でも、元気ですよ♡', 'But it is healthy ♡', { both: true })] : [L(`${n}ちゃんは……元気です。たぶん。`, `${n} is... healthy. Probably.`, { both: true })]),
    L('あの方のことは、聞かないでくださいね♡', 'Please do not ask me about that person ♡', { both: true }), L('お大事に♡', 'Take care ♡', { end: true, both: true })];
}
/** His counter (mech parts, server/catalog/mine.js). Prices and what a part does are in English whatever the 訳 button says. */
export const COUNTER = { title: L('部品', 'Parts'), hand: L('カーテンのうしろから、手が出てきた。値段表を持っている。', 'A hand comes out from behind the curtain. It is holding a price list.'),
  none: L('あの方は、手がけた子にしか部品をつけません。', 'He only fits parts to a bug he has already worked on.'), one: L('一匹に、ひとつ。', 'One part a bug.'), close: L('とじる', 'Close') };
/** His second trade behind the curtain: spare bugs reduced into an XP reduction. */
export const TONIC = {
  title: L('滋養', 'Tonic'),
  heading: L('滋養', 'Bug Tonic'),
  hand: L('カーテンのうしろから、泡だて器と小さな皿が出てきた。', 'A hand comes out from behind the curtain holding a whisk and a small dish.'),
  rule: L('バグを1匹差し出して濃縮し、別の子に飲ませてXPにします。差し出した子は二度と戻りません。', 'Sacrifice one bug behind the curtain to whisk it into XP for another. Sacrificed bugs are gone forever.'),
  stepDrink: L('1. 飲むバグ', '1. Who drinks'),
  stepDrinkSub: L('XPと満腹100%', '+XP & 100% Fed'),
  stepSacrifice: L('2. 材料にするバグ', '2. Sacrifice for the bowl'),
  stepSacrificeSub: L('二度と戻りません', 'gone forever — he keeps the shell'),
  groupFarm: L('GFR Farms の余りバグ', 'GFR Farms spares'),
  groupBarn: L('牧場の現役バグ（チーム）', 'Active Barn bugs (on your team)'),
  noFarmNote: L('GFR Farms に余りはいません — 牧場の現役バグ：', 'No spares at GFR Farms — active Barn bugs on your team:'),
  none: L('材料になる他のバグがいません。牧場かGFR Farmsにもう1匹連れてきてください。', 'No other bugs to sacrifice. Keep an extra bug in a stall or at GFR Farms first.'),
  noTarget: L('飲ませられるバグが牧場にいません。', 'No active bug in the Barn is ready to drink.'),
  warn: L('渡した子は、戻ってきません。殻だけ残ります。', 'He keeps the shell. This bug does not come back.'),
  close: L('とじる', 'Close'),
};
export const TONIC_PANELS = [
  L('ナースが、耳あてをつけた。', 'The nurse has put on earmuffs.', { src: '/bugcenter/tonic-1.jpg', tonicArt: 0 }),
  L('泡だて器の使いみちが、わかった。', 'So that is what the whisk was for.', { src: '/bugcenter/tonic-2.jpg', tonicArt: 1 }),
  L('カーテンの向こうで、湿った音がする。', 'Wet noises, behind the curtain.', { src: '/bugcenter/tonic-3.jpg', tonicArt: 2 }),
  L('あたたかいうちに、どうぞ。', 'Best while it is still warm.', { src: '/bugcenter/tonic-4.jpg', tonicArt: 3 }),
];
export const TONIC_RECEIPT = {
  ingredients: L('材料', 'Ingredients'),
  extraction: L('濃縮', 'Reduction'),
  shell: L('殻の処分', 'Shell disposal'),
  fed: L('満腹度', 'Appetite'),
  xp: L('滋養', 'Tonic XP'),
};
export function tonicAfter(tonic) {
  const target = tonic?.name || 'It';
  const donor = tonic?.donor?.name || 'that bug';
  return [
    L(`${target}ちゃん、つやつやになりましたね♡`, `${target} is looking wonderfully glossy ♡`, { both: true }),
    L(`${donor}ちゃんのことは……聞かないでくださいね♡`, `Please do not ask me about ${donor} ♡`, { both: true }),
    L('お大事に♡', 'Take care ♡', { end: true, both: true }),
  ];
}
export const NO = L('わかりました。またいつでもどうぞ♡', 'Understood. Drop by any time ♡', { end: true });
export const REST = L('わかりました。ゆっくり休ませてあげましょうね♡', "Understood. We'll let it rest ♡", { end: true });
export const OOPS = (msg) => L('あら？機械の調子が……もう一度お願いします。', `Oh? The machine is acting up... please try again. (${msg})`, { end: true });

/** Signage around the room: Japanese, its reading, and English for the 訳 toggle. */
export const SIGNS = {
  title: { ja: 'バグセンター', en: 'Bug Center' },
  desk: { ja: '受付', rt: 'うけつけ', en: 'Reception' },
  machine: { ja: '回復', rt: 'かいふく', en: 'Healing' },
  pc: { ja: 'パソコン', en: 'PC' },
  wait: { ja: '待合室', rt: 'まちあいしつ', en: 'Waiting room' },
  mat: { ja: 'いらっしゃいませ', en: 'Welcome' },
  hours: { ja: '24時間 営業', rt: 'じかん えいぎょう', en: 'Open 24 hours' },
};

/**
 * Everyone the nurse can treat in one go: every knocked-out bug in the stalls. A sick or collected bug needs the
 * specialist first, so then there is no plan (null) and she talks about that one. Rested bugs are free; the rest are
 * `healCost` each. `afford` is the paid ones the bankroll covers, partner first and then the longest wait.
 */
export function healPlan(view) {
  const bugs = view?.stable?.bugs || [];
  if (bugs.some((bug) => bug.sick || bug.taken)) return null;
  const out = bugs.filter((bug) => bug.stage === 'creature' && bug.fainted && !bug.heesheeHeld);
  if (!out.length) return null;
  const free = out.filter((bug) => !(bug.recoverMs > 0));
  const paid = out.filter((bug) => bug.recoverMs > 0).sort((a, b) => (b.partner ? 1 : 0) - (a.partner ? 1 : 0) || b.recoverMs - a.recoverMs);
  const cost = (list) => list.reduce((sum, bug) => sum + (bug.healCost || 0), 0);
  const bankroll = Math.max(0, Number(view?.bankroll) || 0), afford = [];
  for (const bug of paid) if (cost([...afford, bug]) <= bankroll) afford.push(bug);
  return { bugs: out, free, paid, total: cost(paid), bankroll, afford, affordCost: cost(afford) };
}

/** The body for POST /barn/heal-all: which paid bugs, and the most the owner agreed to. */
export function healAllRequest(plan, kind) {
  const pay = kind === 'all' ? plan.paid : kind === 'afford' ? plan.afford : [];
  return { pay: pay.map((bug) => bug.id), total: pay.reduce((sum, bug) => sum + (bug.healCost || 0), 0) };
}

const names = (list) => list.map((bug) => bug.name).join(', ');
const nameJa = (list) => list.map((bug) => `${bug.name}ちゃん`).join('、');
const mins = (ms) => Math.ceil(ms / 60000);

/** The nurse sees the whole waiting room and asks once. The last line carries `choices`, each priced on the button. */
export function greetingAll(plan) {
  const hello = [L('こんにちは！バグセンターへようこそ♡', 'Hello! Welcome to the Bug Center ♡'), L('わたしはナースのヒカリです。', "I'm Nurse Hikari.")];
  const { bugs, free, paid, total, bankroll, afford, affordCost } = plan, n = bugs.length;
  const both = { both: true }; // the money is always said in English too
  const who = n === 1 ? L(`あら……${bugs[0].name}ちゃん、目がぐるぐるですね。`, `Oh dear... ${bugs[0].name}'s eyes are all swirly.`)
    : L(`あら……${n}匹とも、目がぐるぐるですね。${nameJa(bugs)}。`, `Oh dear... all ${n} of them are swirly-eyed: ${names(bugs)}.`);
  const NOPE = { kind: 'no', ja: 'いいえ', en: 'Not now' };
  if (!paid.length) {
    return [...hello, who, L(n === 1 ? 'ゆっくり休めたので、無料ですよ♡' : 'みんなゆっくり休めたので、全員無料ですよ♡', n === 1 ? 'It has rested, so it is free ♡' : 'They have all rested, so everyone is free ♡'),
      L('まとめて元気にしましょうか？', n === 1 ? 'Shall I get it back on its feet?' : 'Shall I heal them all at once?', { choices: [{ kind: 'free', ja: n === 1 ? 'はい · 無料' : '全員 · 無料', en: n === 1 ? 'Yes · free' : 'Heal all · free', main: true }, NOPE] })];
  }
  const wait = L(free.length ? `${nameJa(free)}は無料。${nameJa(paid)}は、あと${mins(Math.max(...paid.map((b) => b.recoverMs)))}分以内に無料になります。`
    : `あと${mins(Math.max(...paid.map((b) => b.recoverMs)))}分休めば、全員無料になります。`,
  free.length ? `${names(free)} ${free.length === 1 ? 'has' : 'have'} rested: free. ${names(paid)} would be free within ${mins(Math.max(...paid.map((b) => b.recoverMs)))} min.`
    : `Within ${mins(Math.max(...paid.map((b) => b.recoverMs)))} min of rest they would all be free.`);
  const each = paid[0].healCost, uniform = paid.every((b) => b.healCost === each);
  if (afford.length === paid.length) {
    // The bill rides on the question itself, so it is on screen with the buttons.
    const askJa = uniform ? `今すぐなら、${paid.length}匹 × $${each} で、合計 $${total} です。どうしますか？` : `今すぐなら、${paid.length}匹で合計 $${total} です。どうしますか？`;
    const askEn = uniform ? `Right now it is ${paid.length} × $${each}, $${total} in all. What would you like?`
      : `Right now it is $${total} in all (${paid.map((b) => `${b.name} $${b.healCost}`).join(', ')}). What would you like?`;
    return [...hello, who, wait, L(askJa, askEn, { ...both, choices: [
      { kind: 'all', ja: `全員 · $${total}`, en: `Heal all ${n} · $${total}`, main: true },
      ...(free.length ? [{ kind: 'free', ja: '無料の子だけ', en: `Free ones only (${free.length})` }] : []), NOPE] })];
  }
  // Short of money: what everyone costs, what you have and what that covers, all in the line with the buttons.
  const short = { ja: `全員だと $${total} ですが、お手持ちは $${Math.floor(bankroll)} ですね。`, en: `Healing everyone now is $${total}, and you have $${Math.floor(bankroll)}.` };
  const can = afford.length ? L(`${short.ja}${afford.length}匹分（$${affordCost}）なら、今すぐできますよ。${nameJa(afford)}。`, `${short.en} I can do ${afford.length} of the ${paid.length} now for $${affordCost}: ${names(afford)}.${free.length ? ` ${names(free)} ${free.length === 1 ? 'is' : 'are'} free either way.` : ''}`, both)
    : L(`${short.ja}${free.length ? '今は、無料の子だけにしましょうか。' : 'ゆっくり休ませてあげましょうね。'}`, `${short.en} ${free.length ? 'For now I can do the free ones.' : 'Let them rest a little; it gets free.'}`, both);
  const choices = [
    ...(afford.length ? [{ kind: 'afford', ja: `${afford.length + free.length}匹 · $${affordCost}`, en: `Heal ${afford.length + free.length} · $${affordCost}`, main: true }] : []),
    ...(free.length ? [{ kind: 'free', ja: '無料の子だけ', en: `Free ones only (${free.length})`, main: !afford.length }] : []), NOPE];
  if (!afford.length && !free.length) return [...hello, who, wait, { ...can, end: true }];
  return [...hello, who, wait, { ...can, choices }];
}

/** After the machine: everyone it healed, then the bill (or none). */
export function allHealed(healed, cost = 0, waiting = [], rand = Math.random) {
  const n = healed.length;
  return withSteezeWink([n > 1 ? L(`お待たせしました！みんな、すっかり元気です！`, `Thank you for waiting! Everyone is fully healed!`) : L(`お待たせしました！${healed[0]?.name || ''}ちゃんはすっかり元気です！`, `Thank you for waiting! ${healed[0]?.name || ''} is fully healed!`),
    cost ? L(`お代は $${cost} です。ありがとうございます♪`, `That comes to $${cost}. Thank you ♪`, { both: true }) : L('お代はいりませんよ。', "There's no charge."),
    ...(waiting.length ? [L(`${nameJa(waiting)}は、もう少し休ませましょうね。`, `${names(waiting)} will rest a little longer.`)] : []),
    L('またいつでも来てくださいね♡', 'Come back any time ♡', { end: true })], healed, rand);
}

/** The 訳 toggle, remembered per player on this device. On by default; a new key so an old saved off does not stick. */
export const enKey = (playerId) => `bba.centerEn.on.${playerId || 'guest'}`;
export function loadEn(storage, playerId) {
  try {
    const v = storage?.getItem(enKey(playerId));
    if (v === '0') return false;
    return true;
  } catch { return true; }
}
export function saveEn(storage, playerId, on) { try { storage?.setItem(enKey(playerId), on ? '1' : '0'); } catch { /* private mode */ } }

/** Dollars and cents, with commas: $3,194.52. */
export const usd = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Preview what handing over `donorSpecies` gives `patientSpecies` after parts surgery (never names stage or cap). */
export function donorPreview(patientSpecies, donorSpecies) {
  if (!donorSpecies) return null;
  const myType = patientSpecies ? typeOf(patientSpecies) : null, donorType = typeOf(donorSpecies);
  if (!donorType || !TYPES[donorType]) return null;
  if (myType && donorType !== myType) {
    const beats = TYPES[donorType].beats.filter((t) => LIVE_TYPES.includes(t)).map((t) => TYPES[t].name).join(', ');
    return { kind: 'splice', type: donorType, typeName: TYPES[donorType].name,
      short: `${TYPES[donorType].name} splice · ±10% vs ${beats}`,
      line: `Donor Splice (${TYPES[donorType].name}): +10% damage to & −10% taken from ${beats}.` };
  }
  const tName = TYPES[donorType].name;
  return { kind: 'frame', type: donorType, typeName: tName,
    short: `${tName} · Reinforced Frame (−6% hit dmg)`,
    line: `Same type (${tName}): Reinforced Frame (−6% hit damage taken).` };
}

/** The emergency-surgery screen's words: who, and exactly what it costs, before anything is taken. Deliberately silent on
 * what the surgery does: that is the reveal's job. `spec` is the barn view's `specialist`. */
export function consentFor(pen, spec, donor = null) {
  if (!pen || !spec) return null;
  const cost = donor ? { parts: donor } : spec.bill ? { bill: spec.bill } : null;
  const splice = donor?.species ? donorPreview(pen.species, donor.species) : null;
  return { name: pen.name, cost, ...(splice ? { splice } : {}), title: `${pen.name} needs emergency surgery`,
    button: donor ? `Hand over ${donor.name} · Save it` : spec.bill ? `Pay ${usd(spec.bill.took)} · Save it` : 'Save it' };
}

/** Group eligible Tonic sacrifice candidates: GFR Farms spares first, then Barn stall bugs with ★ Partner last. */
export function tonicGroupsFor(stable, targetId, openBoutBornAt = null) {
  // the farm view only marks eggs with a stage; everything else there is a hatched bug
  const farm = (stable?.farm || []).filter((x) => x.stage !== 'egg');
  const bugs = (stable?.bugs || []).filter((x) => x.stage === 'creature');
  const farmSpares = farm.map((d) => ({ ...d, stage: 'creature', where: 'farm', whereLabel: 'GFR Farms', openBout: false }));
  const barnSpares = bugs
    .filter((d) => targetId == null || d.id !== targetId)
    .map((d) => ({
      ...d,
      where: d.partner ? 'partner' : 'stall',
      whereLabel: d.partner ? '★ Partner' : 'Stall',
      openBout: openBoutBornAt != null && openBoutBornAt === d.bornAt,
    }))
    .sort((a, b) => (a.partner ? 1 : 0) - (b.partner ? 1 : 0));
  return { farmSpares, barnSpares, total: farmSpares.length + barnSpares.length };
}

/** Plain-English confirmation copy before sacrificing `donor` into XP tonic for `target`. */
export function tonicConsentFor(target, donor, preview) {
  if (!target || !donor || !preview) return null;
  const teamWarn = donor.partner
    ? `${donor.name} is your ★ Partner — another bug will take its place.`
    : (donor.where === 'stall' || donor.whereLabel === 'Stall')
      ? `${donor.name} is in a Barn stall on your active team.`
      : null;
  return {
    title: `Sacrifice ${donor.name} for ${target.name}?`,
    teamWarn,
    confirm: `Sacrifice ${donor.name} · +${preview.xp} XP`,
  };
}
