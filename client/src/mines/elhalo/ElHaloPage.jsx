// First-class /elhalo page, used by the lobby card. Same room as the Hall of Doors, but Exit goes home.
import React from 'react';
import { navigate } from '../../App.jsx';
import { refreshSession } from '../../api.js';
import '../mines.css';
import ElHaloRoom from './ElHaloRoom.jsx';

export default function ElHaloPage() {
  return (
    <div className="mines elh-page" data-test="elhalo-page">
      <ElHaloRoom
        inline
        onExit={() => { refreshSession().catch(() => {}); navigate('/'); }}
        exitLabel="◄ BACK TO THE LOBBY"
        showShift={false}
      />
    </div>
  );
}
