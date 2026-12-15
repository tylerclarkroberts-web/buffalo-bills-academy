import React from 'react';
import { badges, dressingHeal, practiceCommands } from '../../../server/valley/training.js';
import './training.css';

export function Training({ s, me, send, onClose }) {
  const rank = s.trained || 0;
  const next = badges[rank];
  const canEarn = rank < s.home.tier;
  const busy = me.duel || s.invite || !me.partner.hp;
  return (
    <section className="ev-training">
      <h3>{me.partner.name} · Signal practice</h3>
      <small>
        {rank > 0 && badges.slice(0, rank).join(' · ')}
        {rank > 0 && next && <br />}
        {next && (canEarn ? 'Next · ' : 'At tier ' + (rank + 1) + ' · ') + next}
      </small>
      <p>Stand still. Match three calls when you see GO. No jar or health cost.</p>
      <button
        data-act="train"
        disabled={!!busy}
        onClick={() => {
          send({ act: 'train' });
          onClose();
        }}
      >
        {busy ? 'Finish the duel first' : next && canEarn ? 'Train partner' : 'Practice again'}
      </button>
    </section>
  );
}

export function Dressing({ s, me, send, onClose }) {
  const { tier, stock } = s.home;
  if (tier < 2 || (!s.safe && !s.dressing)) return null;
  const healPet = tier >= 4 && me.partner.hp > 0 && me.partner.hp < me.partner.maxHp;
  const need = me.hp < 100 || healPet || (tier >= 3 && s.poisoned);
  const busy = s.hunt || s.target || me.duel || me.swimming;
  return (
    <section className="ev-training">
      <h3>Field dressing</h3>
      <small>
        +{dressingHeal(tier)} HP{tier >= 3 && ' · Clears venom'}
        {tier >= 4 && ' · +25 HP for a standing partner'}
      </small>
      {s.safe ? (
        <>
          <p>Carry one until you leave the valley. Use between hunts in Field kit.</p>
          <button
            data-act="packDressing"
            disabled={!!(s.dressing || me.duel || !stock.resin || !stock.fiber)}
            onClick={() => send({ act: 'packDressing' })}
          >
            {s.dressing ? 'Dressing packed' : 'Pack · 1 resin + 1 fiber'}
          </button>
        </>
      ) : (
        <button
          data-act="dress"
          disabled={!!busy || !need}
          onClick={() => {
            send({ act: 'dress' });
            onClose();
          }}
        >
          {busy ? 'Use between hunts on land' : need ? 'Use dressing' : 'Already healthy'}
        </button>
      )}
    </section>
  );
}

export function DrillHud({ s, pet, act }) {
  const { at, until, done, act: cue } = s.drill;
  const open = s.time >= at && s.time <= until;
  const label = { skill: pet.power, guard: 'Guard', recall: 'Recall' };
  const keys = { skill: 'Q', guard: 'F', recall: 'R' };
  return (
    <div className="ev-drill" data-open={open}>
      <div role="status">
        <span>
          {pet.name} · {done}/3
        </span>
        <strong>{open ? 'GO · ' + label[cue] : done ? 'Good! Get ready…' : 'Get ready…'}</strong>
        <progress aria-label="Time left" value={open ? until - s.time : 0} max={until - at} />
      </div>
      <div className="ev-calls">
        {practiceCommands.map((a) => (
          <button key={a} data-act={a} disabled={!open} onClick={() => act(a)}>
            <kbd>{keys[a]}</kbd> {label[a]}
          </button>
        ))}
        <button data-act="stopTraining" onClick={() => act('stopTraining')}>
          <kbd>Esc</kbd> Stop
        </button>
      </div>
    </div>
  );
}
