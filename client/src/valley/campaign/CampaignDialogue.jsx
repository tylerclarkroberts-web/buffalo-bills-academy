import React, { useState } from 'react';
import { DIALOGUES, NPCS_BY_ID } from '../../../../server/valley/campaign/content.js';
import './campaign.css';

function returningNote(npcId, campaign, burned) {
  const done = campaign?.completedQuests || [];
  const objs = campaign?.completedObjectives || [];
  const camps = campaign?.discoveredCamps || [];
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
    return objs.includes('obj-zog-ledger')
      ? 'Union Local #994 remembers its friends—and thanks for fishing my Poker Ledger out of the flats. Take five on the barge deck anytime.'
      : 'Union Local #994 remembers its friends. By the way, my waterlogged Union Poker Ledger is still sitting southwest of the barge on the Dead Sea flats—worth a tidy Scrip bonus if you sneak past the Raptor.';
  }
  if (npcId === 'npc-maren' && done.includes('mq-1-3')) {
    return done.includes('sq-unsalted-reagent')
      ? 'The Abbey lamps burn steadier since you brought the sulfur-fern reagent. Pax et acidum, traveler.'
      : 'Act I is settled and the Abbey’s doors stay open to you. The sulfur-fern reagent still waits in Glasswood if you want it.';
  }
  if (npcId === 'npc-nixon-drop' && done.includes('sq-nixon-dead-drop')) {
    return '*CLICK-WHISS* "...calibration tape received, miner. Outstanding discretion. Checkers II sends his regards."';
  }
  if (npcId === 'npc-gondwana-envoy' && camps.includes('new-gondwana')) {
    return 'Welcome back to the Dino Gate. Our zoning forms are filed and the lower elevator still awaits Act II.';
  }
  if (npcId === 'npc-cult-herald' && camps.includes('scaled-church')) {
    return 'Peace upon your pickaxe, warm-blood. Mother Agatha’s tabernacle kettle is always simmering.';
  }
  if (npcId === 'npc-vex-relay' && camps.includes('chrome-harvesters')) {
    return '*WHIRR-CLICK* "SURFACE MINER RECOGNIZED. STILL ACCEPTING IBUPROFEN DONATIONS."';
  }
  return null;
}

function choiceStatus(choice, campaign) {
  const done = campaign?.completedQuests || [];
  const active = campaign?.activeQuests || [];
  const eff = choice?.effects;
  if (!eff) return null;
  if (eff.completeQuest && done.includes(eff.completeQuest)) return 'Done';
  if (eff.startQuest && done.includes(eff.startQuest)) return 'Done';
  if (eff.startQuest && active.includes(eff.startQuest)) return 'Active';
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
            {node.choices.map((choice) => {
              const tag = choiceStatus(choice, campaign);
              return (
                <button
                  key={choice.id}
                  type="button"
                  className={'s13-choice' + (tag === 'Done' ? ' s13-choice-done' : '')}
                  data-choice={choice.id}
                  onClick={() => pick(choice)}
                >
                  <span>{choice.label}</span>
                  {tag && <span className={'s13-choice-tag' + (tag === 'Done' ? ' is-done' : '')}>{tag}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
