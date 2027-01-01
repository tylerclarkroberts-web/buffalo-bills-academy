import React, { Suspense, lazy, useEffect, useState } from 'react';
import Home from './Home.jsx';
import StartTablePage from './StartTable.jsx';
import { Profile, Leaderboard } from './People.jsx';
const HoofSocialPage = lazy(() => import('./HoofSocial.jsx').then((m) => ({ default: m.HoofSocialPage })));
import Invest from './Invest.jsx';
import { Shell } from './Shell.jsx';
import { useSession, currentSession } from './api.js';
import { faceRedirect, safeNext } from './faceGate.js';
import AdminBoundary, { BoScreen } from './admin/AdminBoundary.jsx';
import SecurityGate from './security/SecurityGate.jsx';
import BunkmeisterPlayer from './audio/BunkmeisterPlayer.jsx';

const TablePage = lazy(() => import('./TablePage.jsx')); // the card table, its bug sprites and fight screen stay out of every other page's download
const Mines = lazy(() => import('./mines/Mines.jsx'));
const AvatarMaker = lazy(() => import('./avatar/AvatarMaker.jsx'));
const Multi = lazy(() => import('./Multi.jsx'));
const Barn = lazy(() => import('./barn/Barn.jsx'));
const Store = lazy(() => import('./store/Store.jsx'));
const Briefcase = lazy(() => import('./briefcase/Briefcase.jsx'));
const Slots = lazy(() => import('./slots/SlotsRouter.jsx'));
const Blackjack = lazy(() => import('./bj/BlackjackPage.jsx'));
const Scum = lazy(() => import('./scum/ScumPage.jsx'));
const Conquest = lazy(() => import('./Conquest.jsx'));
const Room = lazy(() => import('./room/Room.jsx'));
const Foff = lazy(() => import('./foff/Foff.jsx'));
const Admin = lazy(() => import('./admin/AdminPage.jsx'));
const PovPreview = lazy(() => import('./bj/PovPreviewPage.jsx'));
const MinePreview = lazy(() => import('./mines/MinePreviewPage.jsx'));
const ElHalo = lazy(() => import('./mines/elhalo/ElHaloPage.jsx'));
const Bichos = lazy(() => import('./bichos/BichosPage.jsx'));
const Colonia = lazy(() => import('./colonia/ColoniaPage.jsx'));
const Party = lazy(() => import('./party/PartyPage.jsx'));
const Tourney = lazy(() => import('./Tourney.jsx'));
const Worksheet = lazy(() => import('./leprechaun/Worksheet.jsx'));
const PartyInvite = lazy(() => import('./party/PartyInvite.jsx')); // signed-out visitors on an invite link
const Throwdown = lazy(() => import('./throwdown/ThrowdownPage.jsx'));
const Bunkmanji = lazy(() => import('./bunkmanji/Bunkmanji.jsx')); // hidden until you dig it up

export function navigate(path, { replace = false } = {}) {
  if (path === window.location.pathname + window.location.search) return;
  if (!window.dispatchEvent(new CustomEvent('bba:navigate', { detail: { path }, cancelable: true }))) return;
  window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
/** The mines live in a different world: a short wipe, then the page swaps. */
export function goToMines() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return navigate('/mines');
  const el = document.createElement('div');
  el.className = 'mine-wipe';
  el.innerHTML = '<span>DESCENDING&nbsp;&nbsp;▼&nbsp;&nbsp;LEVEL&nbsp;-1</span>';
  document.body.appendChild(el);
  setTimeout(() => { navigate('/mines'); setTimeout(() => el.remove(), 400); }, 1050);
}
const LAST = 'bba.lastTable';
export const lastTable = () => { try { return localStorage.getItem(LAST); } catch { return null; } };
export const rememberTable = (code) => { try { localStorage.setItem(LAST, code); } catch { /* private mode */ } };

export default function App() {
  // Bunkmeister FM sits beside the pages, so it keeps playing while the page underneath changes.
  return <><SecurityGate home={() => navigate('/')}><Pages /></SecurityGate><BunkmeisterPlayer /></>;
}

function Pages() {
  const [loc, setLoc] = useState(window.location.pathname + window.location.search);
  const { me, loading } = useSession();
  useEffect(() => {
    const on = () => setLoc(window.location.pathname + window.location.search);
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const path = loc.split('?')[0];
  const query = new URLSearchParams(loc.split('?')[1] || '');
  // "Add your face" is part of signing in: anyone signed in without an avatar goes there first.
  useEffect(() => {
    // Read the live session, not this render's copy: a route change can render before a session update.
    const to = faceRedirect({ me: currentSession().me, path, loc });
    if (to) navigate(to, { replace: true });
  }, [me?.id, me?.hasAvatar, path]);
  if (path.startsWith('/mines')) return <Suspense fallback={<div style={{ background: '#020402', minHeight: '100vh' }} />}><Mines /></Suspense>;
  if (path === '/bunkmanji' && (loading || me?.bunkmanji?.found)) return loading ? <div style={{ background: '#070504', minHeight: '100vh' }} /> : <Suspense fallback={<div style={{ background: '#070504', minHeight: '100vh' }} />}><Bunkmanji /></Suspense>;
  // owner only; the API enforces it. The boundary means a crash or a failed download shows a message, never a blank page.
  if (path === '/admin/bj-preview' || path.startsWith('/admin/bj-preview')) return <AdminBoundary><Suspense fallback={<BoScreen testId="bo-loading"><p style={{ margin: 0, opacity: 0.7 }}>Opening the preview…</p></BoScreen>}><PovPreview /></Suspense></AdminBoundary>;
  if (path === '/admin/mine-preview' || path.startsWith('/admin/mine-preview')) return <AdminBoundary><Suspense fallback={<BoScreen testId="bo-loading"><p style={{ margin: 0, opacity: 0.7 }}>Opening the preview…</p></BoScreen>}><MinePreview /></Suspense></AdminBoundary>;
  if (path === '/admin' || path === '/admin/') return <AdminBoundary><Suspense fallback={<BoScreen testId="bo-loading"><p style={{ margin: 0, opacity: 0.7 }}>Opening the back office…</p></BoScreen>}><Admin /></Suspense></AdminBoundary>;
  const bx = path.match(/^\/bichos(?:\/([A-Za-z0-9]{4,8}))?\/?$/);
  const t = path.match(/^\/t\/([A-Za-z0-9]{4,8})/);
  const p = path.match(/^\/players\/([\w-]+)/);
  const room = path.match(/^\/rooms\/([\w-]+)\/?$/);
  const partyInvite = path.match(/^\/party\/(?!practice\/?$)([A-Za-z0-9]{4,8})\/?$/);
  let page;
  if (path === '/foff') page = <Suspense fallback={<div className="screen" style={{ background: '#0b1c13' }} />}><Foff /></Suspense>;
  else if (path === '/elhalo' || path === '/elhalo/') page = <Suspense fallback={<div className="screen" style={{ background: '#1d0f24' }} />}><ElHalo /></Suspense>;
  else if (bx) page = <Suspense fallback={<div className="screen" style={{ background: '#2a1a3a' }} />}><Bichos code={bx[1] ? bx[1].toUpperCase() : null} /></Suspense>;
  else if (path === '/colonia' || path.startsWith('/colonia/')) page = <Suspense fallback={<div className="screen" style={{ background: '#2a2233' }} />}><Colonia code={(path.split('/')[2] || '').toUpperCase() || null} /></Suspense>;
  else if (path === '/throwdown' || path === '/throwdown/') page = <Suspense fallback={<div className="screen" style={{ background: '#0d0a0f' }} />}><Throwdown /></Suspense>;
  else if ((path === '/party' || path.startsWith('/party/')) && me?.party) page = <Suspense fallback={<div className="screen" style={{ background: '#f6ecd9' }} />}><Party path={path} /></Suspense>;
  else if (partyInvite) page = !me ? (loading ? <div className="screen" /> : <Suspense fallback={<div className="screen" />}><PartyInvite code={partyInvite[1].toUpperCase()} path={path} /></Suspense>) : <Suspense fallback={<div className="screen" style={{ background: '#f6ecd9' }} />}><Party path={path} /></Suspense>; // an invite link opens for anyone; the server decides what they can see
  else if (path.startsWith('/welcome') || path.startsWith('/profile/face')) {
    const next = safeNext(query.get('next') || (path.startsWith('/profile') ? '/profile' : '/'));
    page = <Suspense fallback={<div className="screen" />}><AvatarMaker next={next} retake={path.startsWith('/profile')} /></Suspense>;
  } else if (t) page = <Suspense fallback={<div className="screen" />}><TablePage key={`${t[1].toUpperCase()}.${me?.id || 'spectator'}`} code={t[1].toUpperCase()} /></Suspense>;
  else if (path === '/new' || path === '/new/') page = <StartTablePage key={me?.id || 'signed-out'} />; // v174: the lobby's Start a table form, on its own page
  else if (path.startsWith('/multi')) page = <Suspense fallback={<div className="screen" />}><Multi wanted={(query.get('t') || '').split(',').filter(Boolean)} /></Suspense>;
  else if (path.startsWith('/conquest')) page = <Suspense fallback={<div className="screen muted">Loading Risk bets…</div>}><Conquest /></Suspense>;
  else if (path === '/room' || room) page = <Suspense fallback={<div className="screen muted">Opening the bunkhouse…</div>}><Room key={`${room?.[1] || 'mine'}.${me?.id || 'visitor'}`} id={room?.[1]} /></Suspense>;
  else if (path.startsWith('/profile')) page = <Profile key={`${me?.id || 'signed-out'}.self`} />;
  else if (p) page = <Profile key={`${me?.id || 'signed-out'}.${p[1]}`} id={p[1]} />;
  else if (path === '/worksheet') page = <Suspense fallback={<div className="screen" />}><Worksheet /></Suspense>;
  else if (path === '/hoof-social' || path.startsWith('/hoof-social/')) page = <Suspense fallback={<div className="screen" />}><HoofSocialPage path={path} /></Suspense>;
  else if (path.startsWith('/leaderboard')) page = <Leaderboard path={path} />;
  else if (path.startsWith('/invest')) page = <Invest />;
  else if (path.startsWith('/briefcase')) page = <Suspense fallback={<div className="screen" />}><Briefcase /></Suspense>;
  else if (path.startsWith('/store')) page = <Suspense fallback={<div className="screen" />}><Store /></Suspense>;
  else if (path === '/bj' || path.startsWith('/bj/')) page = <Suspense fallback={<div className="screen" />}><Blackjack code={(path.split('/')[2] || '').toUpperCase() || null} /></Suspense>;
  else if (path === '/scum' || path.startsWith('/scum/')) page = <Suspense fallback={<div className="screen" />}><Scum code={(path.split('/')[2] || '').toUpperCase() || null} /></Suspense>;
  else if (path === '/tourney' || path === '/tourney/') page = <Suspense fallback={<div className="screen" />}><Tourney /></Suspense>;
  else if (path.startsWith('/slots')) page = <Suspense fallback={<div className="screen" />}><Slots path={path} /></Suspense>;
  else if (path.startsWith('/barn')) page = <Suspense fallback={<div className="screen" />}><Barn /></Suspense>;
  else page = <Home key={me?.id || 'signed-out'} tab={query.get('tab') || undefined} />; // '/' and old '/lobby' links: the card room lobby
  return <Shell path={path}>{page}</Shell>;
}
