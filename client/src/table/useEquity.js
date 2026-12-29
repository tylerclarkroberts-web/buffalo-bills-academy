import { useEffect, useState } from 'react';
import { computeEquity, equityFacts, formatEquity, madeHandName } from '../../../server/engine/equity.js';

let worker = null;
let workerOk = true;
let seq = 0;

// Bounded LRU cache so re-renders or returning to the same hand state are instant (0ms)
const CACHE_MAX = 64;
const cache = new Map();

function cacheGet(key) {
  if (!cache.has(key)) return null;
  const val = cache.get(key);
  cache.delete(key);
  cache.set(key, val);
  return val;
}

function cacheSet(key, val) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, val);
  if (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
}

function getWorker() {
  if (worker || !workerOk) return worker;
  if (typeof Worker === 'undefined') { workerOk = false; return null; }
  try {
    worker = new Worker(new URL('./equity.worker.js', import.meta.url), { type: 'module' });
    worker.onerror = () => { workerOk = false; worker?.terminate(); worker = null; };
    return worker;
  } catch {
    workerOk = false;
    return null;
  }
}

function runEquity(input) {
  const w = getWorker();
  if (!w) return Promise.resolve(computeEquity(input));
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const onMsg = (e) => {
      if (e.data?.id !== id) return;
      w.removeEventListener('message', onMsg);
      if (e.data.error) reject(new Error(e.data.error));
      else resolve(e.data.result);
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ id, input });
  });
}

function factKey(f) {
  if (!f) return '';
  return `${f.hole.join(' ')}|${f.board.join(' ')}|${f.opponents}|${f.rangeKey || ''}`;
}

function holeKey(f) {
  return f ? f.hole.join(' ') : '';
}

/** Live equity bar for the viewing player only. Hidden when folded, not in a hand, or during showdown. */
export function useHandEquity(view, { paused = false } = {}) {
  const facts = paused ? null : equityFacts(view);
  const key = factKey(facts);
  const hKey = holeKey(facts);
  const cached = key ? cacheGet(key) : null;
  const [state, setState] = useState(() => (cached ? { key, hKey, eq: cached } : { key: '', hKey: '', eq: null }));

  useEffect(() => {
    if (!facts) {
      setState({ key: '', hKey: '', eq: null });
      return;
    }
    const hit = cacheGet(key);
    if (hit) {
      setState({ key, hKey, eq: hit });
      return;
    }
    let cancelled = false;
    runEquity(facts).then((r) => {
      if (cancelled) return;
      cacheSet(key, r);
      setState({ key, hKey, eq: r });
    }).catch(() => {
      if (!cancelled) setState({ key: '', hKey: '', eq: null });
    });
    return () => { cancelled = true; };
  }, [key]);

  if (!facts) return null;
  const activeEq = cached || (state.key === key ? state.eq : (state.hKey === hKey ? state.eq : null));
  if (!activeEq) return null;
  return { ...formatEquity(activeEq), made: madeHandName(facts.hole, facts.board) };
}
