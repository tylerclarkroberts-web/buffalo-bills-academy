import { useEffect, useRef, useState } from 'react';

// A timecard stamped in August '94, still counting toward today's headcount.
// Remember actual sightings per miner on this device, never across accounts.
const recent = new Map();
const SIX_HOURS = 6 * 60 * 60 * 1000;

export function punchClock(id, now = Date.now(), roll = Math.random) {
  const key = 'acidMine.payroll.' + id;
  let last = recent.get(id);
  try { last = Number(window.localStorage.getItem(key)) || last; } catch { /* private mode */ }
  if (last && last <= now && (now - last < SIX_HOURS || roll() >= 1 / 3)) return false;
  recent.set(id, now);
  try { window.localStorage.setItem(key, String(now)); } catch { /* keep the in-memory cooldown */ }
  return true;
}

export function usePayrollSignal(miner, inspecting, audio) {
  const checked = useRef(null), heard = useRef(null);
  const [signal, setSignal] = useState(false);
  useEffect(() => {
    if (!miner || checked.current === miner) return;
    // Don't light the tab behind a prompt or after the miner already looked.
    if (inspecting) { checked.current = miner; return; }
    let timer;
    function schedule() {
      clearTimeout(timer);
      if (document.hidden) { setSignal(false); return; }
      if (checked.current === miner) return;
      timer = setTimeout(() => {
        checked.current = miner;
        if (!punchClock(miner)) return;
        setSignal(true);
        timer = setTimeout(() => setSignal(false), 3000);
      }, 1000);
    }
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      document.removeEventListener('visibilitychange', schedule);
      clearTimeout(timer);
      setSignal(false);
    };
  }, [miner, inspecting]);

  // The office starts muted. Let a miner who turns sound on to inspect the
  // timecard hear it, without retriggering on every click.
  const audible = signal || inspecting;
  useEffect(() => {
    if (!miner || !audible || !audio || document.hidden || heard.current === miner) return;
    const stop = audio.payrollClunk();
    if (!stop) return;
    heard.current = miner;
    document.addEventListener('visibilitychange', stop, { once: true });
    return () => {
      document.removeEventListener('visibilitychange', stop);
      stop();
    };
  }, [miner, audible, audio]);
  return !!miner && !inspecting && signal;
}
