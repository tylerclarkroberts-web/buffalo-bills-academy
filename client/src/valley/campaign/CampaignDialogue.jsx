import React, { useState } from 'react';
import { DIALOGUES, NPCS_BY_ID } from '../../../../server/valley/campaign/content.js';
import './campaign.css';

function returningNote(npcId, campaign, burned) {
  const done = campaign?.completedQuests || [];
  if (npcId === 'npc-hikari') {
    if (burned) return 'Easy there—step inside my clinic tent behind me and I’ll dress those geyser burns right away.';
    if (campaign?.masterTimePunch) return 'Legal Landlord of Shaft 13! Your clinic visits are on the house forever, friend.';
    if (done.includes('mq-prologue')) return 'Good to see you back in one piece. Kettle’s always on if you need a breather.';
  }
  if (npcId === 'npc-heeshee' && done.includes('mq-prologue')) {
    return done.includes('mq-1-3')
      ? 'Master Gear #1 is back on the board and the Intake Clock finally stopped rattling. Proud of you, kid.'
      : 'Good seeing you back at Camp Zero. Keep following the rails and your Campaign Journal leads.';
  }
  if (npcId === 'npc-kip' && done.includes('mq-1-1')) {
    return done.includes('sq-silent-relay')
      ? 'Relay’s humming and the 2847 elevator owes you one. Stop by Camp Chrono-9 anytime.'
      : 'Glad you made it back to Chrono-9. If you’re feeling sneaky, my Harmonic Relay is still out in Boot Marsh.';
  }
  if (npcId === 'npc-greg' && done.includes('mq-1-2')) {
    return 'Union Local #994 remembers its friends. Take five on the barge deck whenever you need shade.';
  }
  if (npcId === 'npc-maren' && done.includes('mq-1-3')) {
    return done.includes('sq-unsalted-reagent')
      ? 'The Abbey lamps burn steadier since you brought the sulfur-fern reagent. Pax et acidum, traveler.'
      : 'Act I is settled and the Abbey’s doors stay open to you. The sulfur-fern reagent still waits in Glasswood if you want it.';
  }
  return null;
}

export default function CampaignDialogue({ npcId, campaign, burned, send, onClose }) {
  const npc = NPCS_BY_ID[npcId];
  const dlg = DIALOGUES[npcId];
  const [nodeId, setNodeId] = useState(dlg?.start || 'intro');

  if (!npc || !dlg) return null;
  const node = dlg.nodes[nodeId] || dlg.nodes[dlg.start];
  if (!node) return null;
  const statusNote = nodeId === (dlg.start || 'intro') ? returningNote(npcId, campaign, burned) : null;

  function pick(choice) {
    send({ act: 'campaignTalk', npcId, nodeId, choiceId: choice.id });
    if (choice.next && dlg.nodes[choice.next]) {
      setNodeId(choice.next);
    } else {
      onClose();
    }
  }

  return (
    <div className="s13-modal-backdrop" role="dialog" aria-modal="true" aria-label={node.speaker} data-test="campaign-dialogue">
      <div className="s13-card s13-card-sm">
        <div className="s13-header">
          <div>
            <h2>{node.speaker}</h2>
            <div className="s13-meta">
              <span className="s13-badge" style={{ borderLeft: '3px solid ' + npc.accent }}>
                {node.tag}
              </span>
              <span>{npc.regionName}</span>
            </div>
          </div>
          <button type="button" className="s13-close" onClick={onClose}>
            <span className="s13-kbd-hint">Esc · </span>Leave
          </button>
        </div>
        <div className="s13-body">
          {statusNote && <div className="s13-status-note">{statusNote}</div>}
          <p className="s13-dialogue-text">{node.text}</p>
          <div className="s13-choices">
            {node.choices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                className="s13-choice"
                data-choice={choice.id}
                onClick={() => pick(choice)}
              >
                {choice.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
