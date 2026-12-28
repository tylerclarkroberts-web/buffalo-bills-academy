import React, { useState } from 'react';
import { DIALOGUES, NPCS_BY_ID } from '../../../../server/valley/campaign/content.js';
import './campaign.css';

export default function CampaignDialogue({ npcId, send, onClose }) {
  const npc = NPCS_BY_ID[npcId];
  const dlg = DIALOGUES[npcId];
  const [nodeId, setNodeId] = useState(dlg?.start || 'intro');

  if (!npc || !dlg) return null;
  const node = dlg.nodes[nodeId] || dlg.nodes[dlg.start];
  if (!node) return null;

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
            Esc · Leave
          </button>
        </div>
        <div className="s13-body">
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
