import React, { useEffect, useRef, useState } from 'react';
import { fieldLook, options, ranges } from '../../../server/valley/locker.js';
import { api } from '../api.js';
import './locker.css';

const hairColors = ['#211a1a', '#5d3525', '#af5232', '#e8b863', '#a19b96', '#faf0d6', '#3da88a'];
const uniform = ['#263e5e', '#32776a', '#ab3931', '#e19131', '#6d5288', '#e1d5b3', '#242127'];
const tones = [...options.skin].sort().reverse();
const skinNames = ['Very light', 'Light', 'Light medium', 'Medium', 'Medium tan', 'Medium deep', 'Deep', 'Very deep'];
const fitKeys = ['zoom', 'width', 'x', 'y', 'tilt', 'light'];

export default function MinerLocker({ id, locker, entering, onCancel, onDone }) {
  const dialog = useRef(null), canvas = useRef(null), mirror = useRef(null), drag = useRef(null);
  const [tab, setTab] = useState('Face');
  const [close, setClose] = useState(true), [angle, setAngle] = useState(0);
  const [draft, setDraft] = useState(() => ({
    ...locker.saved, ...(locker.photo == null && locker.saved?.photo ? { photo: false } : {}),
  }));
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [status, setStatus] = useState('Hanging the mirror…');
  const [failed, setFailed] = useState(false);
  const value = key => draft[key] ?? locker.defaults[key] ?? ranges[key]?.[2];
  const photo = value('photo');
  const movingPhoto = photo && tab === 'Face' && close;
  const change = patch => setDraft(old => ({ ...old, ...patch }));

  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    const lost = () => setFailed(true);
    const target = canvas.current;
    target.addEventListener('webglcontextlost', lost);
    let live = true;
    import('./lockerMirror.js').then(({ lockerMirror }) => {
      if (!live) return;
      mirror.current = lockerMirror(target, setStatus);
      setStatus('');
    }).catch(() => { if (live) lost(); });
    return () => {
      live = false;
      target.removeEventListener('webglcontextlost', lost);
      mirror.current?.dispose();
      mirror.current = null;
      el.close();
    };
  }, []);
  useEffect(() => {
    mirror.current?.update({ player: { id, ...fieldLook(locker, draft) }, close, angle });
  }, [id, locker, draft, close, angle, status]);

  async function save() {
    setBusy(true);
    setError('');
    try {
      const result = await api('POST', '/valley/locker', draft);
      if (dialog.current?.open) onDone(result);
    } catch (e) {
      setBusy(false);
      setError(e.status === 409 ? e.message : 'Couldn’t save your look. Try again.');
    }
  }
  function slide(key, label) {
    const [min, max] = ranges[key];
    return <label className="locker-range">
      <span>{label}</span>
      <input type="range" aria-label={label} min={min} max={max} value={value(key)}
        onChange={e => change({ [key]: Number(e.target.value) })} />
      <span>{value(key)}{key === 'tilt' ? '°' : '%'}</span>
    </label>;
  }
  function choices(key, title) {
    return <div role="group" aria-label={title}>
      <h3>{title}</h3>
      <div className="locker-choices">
        {options[key].map(option => <button key={option} aria-pressed={value(key) === option}
          onClick={() => change({ [key]: option })}>{option}</button>)}
      </div>
    </div>;
  }
  function colors(key, title, palette) {
    return <div role="group" aria-label={title}>
      <h3>{title}</h3>
      <div className="locker-swatches">
        {palette.map((color, i) => <button key={color} aria-label={key === 'skin' ? skinNames[i] : title + ' ' + color}
          style={{ '--dye': color }} aria-pressed={value(key) === color}
          onClick={() => change({ [key]: color })} />)}
        {key !== 'skin' && <label className="locker-custom" style={{ '--dye': value(key) }}>
          <input type="color" aria-label={'Custom ' + title.toLowerCase()} value={value(key)}
            onChange={e => change({ [key]: e.target.value })} />
        </label>}
      </div>
    </div>;
  }
  function move(e) {
    const start = drag.current;
    if (!start || start.id !== e.pointerId || busy) return;
    const dx = e.clientX - start.left, dy = e.clientY - start.top;
    if (movingPhoto) {
      const offset = (key, delta) => Math.max(ranges[key][0], Math.min(ranges[key][1],
        Math.round(start[key] + 100 * delta / start.span)));
      change({ x: offset('x', dx), y: offset('y', dy) });
    } else setAngle(start.angle + dx * 0.014);
  }
  return <dialog ref={dialog} className="miner-locker" aria-labelledby="locker-title" data-test="miner-locker"
    onCancel={e => { e.preventDefault(); if (!busy) onCancel(); }}>
    <header>
      <b aria-hidden="true">13</b>
      <div><small>ACID MINE CO. · SHAFT 13</small><h2 id="locker-title">Miner locker</h2></div>
      <button aria-label="Cancel" disabled={busy} onClick={onCancel}>×</button>
    </header>
    <div className="locker-mirror">
      <canvas ref={canvas} aria-label="Your Shaft 13 miner" onPointerDown={e => {
        if (!e.isPrimary || busy) return;
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, left: e.clientX, top: e.clientY, angle,
          x: value('x'), y: value('y'), span: Number(el.dataset.photoSpan) || el.clientHeight };
      }} onPointerMove={move} onLostPointerCapture={() => { drag.current = null; }} />
      {(failed || status) && <span role="status">{failed ? 'Mirror busted. Check WebGL and reopen the locker.' : status}</span>}
      <div className="locker-turn">
        <button aria-label="Turn left" onClick={() => setAngle(angle - Math.PI / 4)}>↶</button>
        <button onClick={() => setAngle(0)}>Front</button>
        <button aria-label="Turn right" onClick={() => setAngle(angle + Math.PI / 4)}>↷</button>
        <button onClick={() => setClose(!close)}>{close ? 'Full body' : 'Close-up'}</button>
      </div>
    </div>
    <div className="locker-menu">
      <div className="locker-tabs" role="group" aria-label="Customize">
        {['Face', 'Build', 'Gear'].map(name => <button key={name} aria-pressed={tab === name}
          onClick={() => { setTab(name); setClose(name === 'Face'); setAngle(0); }}>{name}</button>)}
      </div>
      <fieldset key={tab} className="locker-inputs" disabled={busy}>
        {tab === 'Face' && <>
          <div className="locker-choices" role="group" aria-label="Face source">
            <button aria-pressed={!photo} onClick={() => change({ photo: false })}>Generated</button>
            <button disabled={locker.photo == null} aria-pressed={photo} onClick={() => {
              setClose(true); setAngle(0); change({ photo: true });
            }}>Profile photo</button>
          </div>
          {locker.photo == null && <p>Add a photo in Profile to use it here.</p>}
          {photo ? <>
            <p>{movingPhoto ? 'Drag your photo into place.' : 'Switch to Close-up to drag your photo.'}</p>
            {slide('zoom', 'Zoom')}{slide('width', 'Width')}
            {slide('x', 'Across')}{slide('y', 'Down')}
            {slide('tilt', 'Tilt')}{slide('light', 'Brightness')}
            <button className="locker-reset" onClick={() => {
              setAngle(0); setClose(true);
              setDraft(Object.fromEntries(Object.entries(draft).filter(([key]) => !fitKeys.includes(key))));
            }}>Reset photo fit</button>
          </> : <>
            {choices('style', 'Hair under hat')}
            {value('style') !== 'bald' && colors('hair', 'Hair color', hairColors)}
            {choices('beard', 'Facial hair')}
            {value('beard') !== 'none' && colors('whiskers', 'Facial hair color', hairColors)}
          </>}
        </>}
        {tab === 'Build' && <>
          {slide('height', 'Height')}{slide('weight', 'Weight')}{slide('head', 'Head size')}
          {colors('skin', 'Skin tone', tones)}
          <p>Payroll measures you with the hat on.</p>
        </>}
        {tab === 'Gear' && <>
          {colors('jacket', 'Jacket', uniform)}
          {colors('helmet', 'Hard hat', uniform)}
          {choices('glasses', 'Eyewear')}
          <p>Hard hat required since the incident.</p>
        </>}
      </fieldset>
    </div>
    <footer>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} onClick={() => { setDraft({}); setAngle(0); }}>Reset all</button>
      {entering && (failed || error) && <button disabled={busy} onClick={() => onDone()}>Skip</button>}
      <button className="locker-save" data-test="locker-save" onClick={save} disabled={busy}>
        {busy ? 'Saving…' : entering ? 'Save & continue ►' : 'Save look'}
      </button>
    </footer>
  </dialog>;
}
