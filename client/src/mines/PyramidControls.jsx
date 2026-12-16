import React, { useLayoutEffect, useRef, useState } from 'react';
import { voices } from './returnLine.js';
import './pyramidControls.css';

const places = {
  cavern:'The buried pyramid', stairs:'The long stair', inside:'The pendulum',
  press:'The inner passage', corridor:'Beyond the press', threshold:'The brass door', chamber:'The furnace',
};
const hints = {
  cavern:'Climb the stairs.', stairs:'Go through the arch.', inside:'Take either passage around the pendulum.',
  press:'Keep walking.', threshold:'Go through the door.', chamber:'Walk around the fire to the miners.',
};

export default function PyramidControls({ controller, phase, name, onEnter }) {
  const [near, setNear] = useState(null);
  const [zone, setZone] = useState(null);
  const [guided, setGuided] = useState(false);
  const alone = phase === 'return';
  const compass = useRef(), move = useRef(), action = useRef();
  const keys = useRef(new Set()).current;
  const input = useRef({ dx:0, dy:0, x:0, z:0 }).current;
  const stop = () => { input.follow = false; setGuided(false); };
  function follow(toLift) {
    input.toLift = toLift;
    input.follow = true;
    setGuided(true);
  }
  action.current = onEnter;

  useLayoutEffect(() => {
    const axis = (a,b) => Number(keys.has(a)) - Number(keys.has(b));
    let target = null, place, bearing = 0;
    // Sample continuously without redrawing the HUD on every frame.
    controller.current = {
      read() {
        const follow = input.follow;
        const dx = input.dx, dy = input.dy;
        input.dx = input.dy = 0;
        return {
          forward:follow ? Number(Math.abs(bearing)<1.28) : axis('KeyW','KeyS') + axis('ArrowUp','ArrowDown') + input.z,
          strafe:input.x + axis('KeyD','KeyA'),
          turn:follow ? Math.max(-1,Math.min(1,bearing*4)) : axis('ArrowRight','ArrowLeft'),
          look:axis('PageUp','PageDown'), run:keys.has('ShiftLeft') || keys.has('ShiftRight'),
          dx, dy, toLift:alone || input.toLift,
        };
      },
      update(pos) {
        if (pos.near === 'press') {
          if (target !== 'press') { target = 'press'; action.current(target); }
          return;
        }
        if (pos.zone !== place) { place = pos.zone; setZone(place); }
        if (pos.near !== target) { target = pos.near; setNear(target); }
        if (target && input.follow && (!input.toLift || target === 'lift')) stop();
        bearing = pos.bearing;
        compass.current.style.transform = 'rotate(' + bearing + 'rad)';
      },
    };
    const down = e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'KeyE' && target && !e.repeat) { e.preventDefault(); action.current(target); return; }
      if (!/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Page(Up|Down)|Shift(Left|Right))$/.test(e.code)) return;
      e.preventDefault();
      keys.add(e.code);
      if (input.follow) stop();
    };
    const up = e => keys.delete(e.code);
    const clear = () => {
      keys.clear(); stop();
      Object.assign(input,{x:0,z:0,dx:0,dy:0,stick:null,look:null});
      if (move.current) move.current.style.transform = '';
    };
    window.addEventListener('keydown',down);
    window.addEventListener('keyup',up);
    window.addEventListener('blur',clear);
    document.addEventListener('visibilitychange',clear);
    return () => {
      controller.current = null;
      window.removeEventListener('keydown',down);
      window.removeEventListener('keyup',up);
      window.removeEventListener('blur',clear);
      document.removeEventListener('visibilitychange',clear);
    };
  }, [controller, alone]);

  function drag(e) {
    if (input.stick === e.pointerId) {
      const b = e.currentTarget.getBoundingClientRect();
      const x = e.clientX-b.left-b.width/2, y = e.clientY-b.top-b.height/2;
      const radius = b.width*.33, length = Math.max(radius, Math.hypot(x,y));
      input.x=x/length; input.z=-y/length;
      move.current.style.transform = 'translate(' + input.x*radius + 'px,' + -input.z*radius + 'px)';
    } else if (input.look === e.pointerId) {
      const scale = 2.85 / Math.min(690, innerWidth);
      input.dx += (e.clientX-input.lastX)*scale;
      input.dy -= (e.clientY-input.lastY)*scale;
      input.lastX=e.clientX; input.lastY=e.clientY;
    }
  }
  function capture(e, kind) {
    if (e.button !== 0 || input[kind] != null) return;
    stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    input[kind] = e.pointerId;
    if (kind==='look') { input.lastX=e.clientX; input.lastY=e.clientY; }
    drag(e);
  }
  function release(e) {
    if (input.stick === e.pointerId) {
      input.stick=null; input.x=input.z=0;
      move.current.style.transform = '';
    }
    if (input.look === e.pointerId) input.look=null;
  }
  const events = {onPointerMove:drag, onLostPointerCapture:release};
  const home = alone || input.toLift;
  const actionLabel = near === 'lift' ? 'Ride up to the office' : near === 'door' ? 'Open the door' : 'Talk to '+voices[near];
  const hint = zone === 'press' && phase !== 'explore' ? 'Go around the press.'
    : zone === 'threshold' && phase === 'chamber' ? null : hints[zone];
  return <div className="pyramid-walk" data-test="pyramid-walk" data-zone={zone}>
    <div className="py-look" data-test="py-look" aria-hidden="true" onPointerDown={e=>capture(e,'look')} {...events}/>
    <div className="py-compass"><i ref={compass} aria-hidden="true"/><span>{home ? 'The lift' : places[zone]}</span></div>
    <div className="py-stick" data-test="py-stick" aria-hidden="true" onPointerDown={e=>capture(e,'stick')} {...events}><b ref={move}/></div>
    <div className="py-go">
      {guided ? <button data-test="py-stop" onClick={stop}>Stop walking</button>
        : near ? <button key="use" data-test="py-interact" onClick={()=>action.current(near)}>
          {actionLabel} <kbd>E</kbd></button>
        : !alone && <button key="follow" data-test="py-follow" onClick={()=>follow(false)}>Follow {name}</button>}
      {!guided && near !== 'lift' && phase !== 'explore' &&
        <button data-test="py-return" onClick={()=>follow(true)}>Walk to lift</button>}
    </div>
    <div className="py-help">{!near && !home && hint && <span>{hint}</span>}
      <span className="py-keys">WASD to move · Drag or use arrows to look</span>
      <span className="py-touch">Stick to move · Swipe to look</span>
    </div>
  </div>;
}
