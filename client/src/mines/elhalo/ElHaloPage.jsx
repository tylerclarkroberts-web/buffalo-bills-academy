// First-class /elhalo page, used by the lobby card. Same room as the Hall of Doors, but Exit goes home.
import React, { useEffect, useState } from 'react';
import { navigate } from '../../App.jsx';
import { refreshSession } from '../../api.js';
import '../mines.css';
import ElHaloRoom from './ElHaloRoom.jsx';

export default function ElHaloPage() {
  const [elapsedMs, setElapsedMs] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setElapsedMs(Date.now() - t0), 250);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="mines elh-page" data-test="elhalo-page">
      <ElHaloRoom
        inline
        elapsedMs={elapsedMs}
        onExit={() => { refreshSession().catch(() => {}); navigate('/'); }}
        exitLabel="◄ BACK TO THE LOBBY"
        showShift={false}
      />
    </div>
  );
}
