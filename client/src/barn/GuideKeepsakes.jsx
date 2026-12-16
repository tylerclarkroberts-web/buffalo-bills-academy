import React from 'react';
import './guideKeepsakes.css';

// The order is the guide's paid trip count. No inventory slots or prices.
const gifts = [
  ['Quartz chip', 'He’s always liked shiny things. Today he brought you this little rock.',
    '#bdade1','#695590','M2 10V7H4V5H6V3H11V5H13V8H15V12H12V14H4V12H2Z','M4 9H6V6H10V8H8V10H4Z'],
  ['Brass washer', 'He rolls it across the desk to you. You roll it back.',
    '#f9bf51','#a45a27','M5 2H11V4H13V6H15V11H13V13H11V15H5V13H3V11H1V6H3V4H5Z M6 6V11H10V6Z','M3 6H5V4H10V5H6V6H5V9H3Z'],
  ['Foil star', 'Even with his leg wrapped up, he folded you a star out of a gum wrapper.',
    '#f39e97','#ae495e','M7 1H9V4H11V6H15V9H12V11H11V15H9V13H7V12H6V14H3V11H4V9H2V8H1V6H6V4H7Z','M7 5H9V8H7V9H5V7H7Z'],
  ['Little blue stone', 'His favorite. You try to give it back. He nudges it into your hand.',
    '#54b9ff','#2653a6','M1 9H2V6H4V4H8V3H12V5H14V8H15V12H13V13H10V14H4V13H2V12H1Z','M4 7H6V5H10V6H8V7H6V9H4Z'],
  ['Two halves of a geode', 'One half for your pocket. One for his stall.',
    '#7ce5af','#217764','M1 6H3V4H5V3H7V13H4V12H2V10H1Z M9 3H11V4H13V6H15V10H14V12H12V13H9Z','M3 7H4V5H6V8H5V10H3Z M10 5H12V7H13V9H11V7H10Z'],
];

function Trinket({ item: [name,,color,shade,shape,shine] }) {
  return <svg className="bug-trinket" viewBox="0 0 16 17" aria-hidden="true" shapeRendering="crispEdges">
    <title>{name}</title>
    <path fill={shade} d={shape} fillRule="evenodd" transform="translate(0 1)" />
    <path fill={color} d={shape} fillRule="evenodd" />
    <path fill="#fff9d5" d={shine} />
    <path fill="#fffbe8" d="M13 0h1v1h1v1h-1v1h-1V2h-1V1h1z" />
  </svg>;
}

export function Keepsake({ trips }) {
  return gifts[trips-1] ? <Trinket item={gifts[trips-1]} /> : null;
}

export function ShiftGift({ trips }) {
  const gift = gifts[trips-1];
  if (!gift) return null;
  return <div className="bug-delivery" data-test="guide-keepsake">
    <span><b>{gift[0]}</b> · {gift[1]}</span>
  </div>;
}

export default function GuideKeepsakes({ bug, memory = false }) {
  const items = gifts.slice(0, bug.guideTrips || 0);
  if (!items.length && !bug.lifetimePartner) return null;
  return <details className="bug-gifts" data-test="barn-gifts">
    <summary>{bug.lifetimePartner ? 'Lifetime Partner' : memory ? 'Gifts from ' + bug.name : 'Gifts'}
      {' '}{items.map(item => <Trinket key={item[0]} item={item} />)}
    </summary>
    {bug.lifetimePartner && <p>With {bug.name} as your partner, earn 20% more for acid and get a 1 in 5 chance to fend off Heeshee, Jafar or Osama Kash. {bug.name} deals 20% more damage in fights.</p>}
    {items.map(([name, note]) => <p key={name}><b>{name}.</b> {note}</p>)}
  </details>;
}
