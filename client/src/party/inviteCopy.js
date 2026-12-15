// Copying the invite link, from inside the tap. The clipboard API is missing or refuses in some in-app browsers
// (the iMessage one among them), so there are fallbacks. Everything that needs the tap's permission runs
// synchronously, before any await: once the tap is over, iOS will not allow a copy.

/** The full party URL, whatever the address bar shows (query strings and hashes dropped). */
export function partyUrl(code, loc = window.location) {
  return new URL('/party/' + encodeURIComponent(code), loc.origin).href;
}

/** The old way: a hidden, read-only textarea, selected the way iOS needs, then execCommand('copy'). */
export function legacyCopy(text, doc = document) {
  const ta = doc.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', ''); // no keyboard pops up on iOS
  ta.contentEditable = 'true';
  ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;';
  const host = doc.activeElement?.closest?.('[role=dialog]') || doc.body;
  host.appendChild(ta);
  try {
    ta.focus({ preventScroll: true });
    ta.select();
    ta.setSelectionRange(0, text.length); // iOS ignores select() on its own
    // No Range/Selection calls here: adding a range over the textarea makes WebKit drop the text selection, and the copy gets nothing.
    return doc.execCommand('copy') === true;
  } catch { return false; }
  finally {
    ta.remove();
  }
}

/**
 * Start copying the text. Call it straight from the click handler. Resolves to 'copied', 'shared' (the share sheet
 * opened instead) or 'manual' (nothing could copy it: show the link for the player to copy by hand).
 */
export function copyLink(text, nav = navigator, doc = document) {
  let pending = null;
  try { if (nav.clipboard?.writeText) pending = Promise.resolve(nav.clipboard.writeText(text)).then(() => true, () => false); } catch { pending = null; }
  const legacy = legacyCopy(text, doc); // synchronous, still inside the tap
  return (async () => {
    if (pending && await pending) return 'copied';
    if (legacy) return 'copied';
    if (typeof nav.share === 'function') {
      try { await nav.share({ url: text }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'shared'; }
    }
    return 'manual';
  })();
}
