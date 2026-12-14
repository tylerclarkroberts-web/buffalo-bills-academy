// A GFR Party invite link (/party/CODE) opened by someone who isn't signed in: sign in or make an account right here.
// Username sign-in happens on this page (no redirect), so it works in any in-app browser; Google sign-in comes back to this link.
import React from 'react';
import { SignIn } from '../Home.jsx';

export default function PartyInvite({ code, path }) {
  return (
    <div className="screen" data-test="hd-invite-gate">
      <section className="panel" style={{ maxWidth: 460, margin: '24px auto' }}>
        <div className="panel-head"><span className="western">You're invited to a GFR Party</span><span className="ph-sub">Party {code}</span></div>
        <div className="panel-body">
          <p>Sign in or make a free account to take a seat. You'll come straight back to this party.</p>
          <SignIn compact next={path} startMode="new" />
        </div>
      </section>
    </div>
  );
}
