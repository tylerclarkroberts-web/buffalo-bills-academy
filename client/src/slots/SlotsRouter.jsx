// Routes /slots -> Walkable Slots Parlor, /slots/tootin-weenies -> untouched Tootin' Weenies,
// and /slots/hobbit-hole -> The Hobbit Hole slot machine.
import React, { lazy, Suspense } from 'react';
import { navigate } from '../App.jsx';
import SlotsRoom from './SlotsRoom.jsx';

const TootinWeenies = lazy(() => import('./SlotsPage.jsx'));
const HobbitHole = lazy(() => import('./HobbitHolePage.jsx'));
const KyleLamanite = lazy(() => import('./KyleLamanitePage.jsx'));

export default function SlotsRouter({ path = '/slots' }) {
  const sub = path.replace(/^\/slots\/?/, '').split('/')[0].toLowerCase();

  if (sub === 'hobbit-hole') {
    return (
      <Suspense fallback={<div className="screen" />}>
        <HobbitHole />
      </Suspense>
    );
  }

  if (sub === 'kyle-the-lamanite') {
    return (
      <Suspense fallback={<div className="screen" />}>
        <KyleLamanite />
      </Suspense>
    );
  }

  if (sub === 'tootin-weenies' || sub === 'squatches') {
    return (
      <div className="sr-tootin-wrap">
        <Suspense fallback={<div className="screen" />}>
          <TootinWeenies />
        </Suspense>
        <button
          type="button"
          className="btn ghost small sr-tootin-back"
          onClick={() => navigate('/slots')}
          data-test="back-to-slots-room"
        >
          ← Slots Parlor
        </button>
      </div>
    );
  }

  return <SlotsRoom />;
}
