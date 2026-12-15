import * as T from 'three';
import { makeMiner, sizeMiner } from './figures.js';
import { fitMinerPhoto, minerPortrait } from './minerFace.js';
import { disposeTree } from './facets.js';
import { loadMiner, refine } from './models.js';

// No animation loop or expedition connection. Draw only after a change.
export function lockerMirror(canvas, status, suggest) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 12);
  const key = new T.DirectionalLight(0xffecd1, 2.15);
  const rim = new T.DirectionalLight(0x8eeeff, 2.8);
  key.position.set(-2, 3, 4);
  rim.position.set(2, 1, -3);
  scene.add(new T.HemisphereLight(0xfff8ef, 0xd9c0b2, 1.7), key, rim);
  let model, rig, previous, view, frame, disposed = false;
  function draw() {
    frame = null;
    if (!view || !canvas.clientWidth || !canvas.clientHeight) return;
    const { player, close, angle } = view;
    // Body sliders move the existing rig. Photo sliders repaint its texture.
    // Neither needs to rebuild the mesh or restart a pending image request.
    const { height, weight, head: headSize, headWidth = 100, headHeight = 100, jaw, ...wardrobe } = player.outfit;
    const shape = JSON.stringify([player.colors, player.face.gen, player.face.photo, wardrobe]);
    const fit = JSON.stringify([player.face.fit, headWidth, headHeight]);
    if (previous !== shape) {
      previous = shape;
      if (rig) disposeTree(rig.mesh);
      suggest(null);
      const portrait = minerPortrait(player, (visible, bounds) => {
        if (bounds) suggest(fitMinerPhoto(bounds), fitMinerPhoto(bounds, player.outfit));
        status(visible ? '' : 'Photo missing or out of frame. Reset the fit or use a generated face.');
        requestDraw();
      });
      status(portrait.photo ? 'Loading photo…' : '');
      rig = makeMiner(player.id, model, player.colors, portrait);
      scene.add(rig.mesh);
    } else if (fit !== rig.fit) {
      rig.portrait.refit?.(player.face.fit, player.outfit);
    }
    rig.fit = fit;
    const size = sizeMiner(rig.mesh, player.outfit);
    rig.mesh.rotation.y = angle;
    const ratio = canvas.clientWidth / canvas.clientHeight;
    const head = (headSize ?? 100) / 100;
    const neck = 1.41 * rig.mesh.scale.y;
    const span = close ? Math.max(size.height - neck + 0.23 * head, 0.85 * head / ratio)
      : Math.max(2.52, size.height + 0.18, 1.5 / ratio);
    const focus = close ? (neck + size.height - 0.16 * head) / 2 : size.height / 2;
    canvas.dataset.photoSpan = String(0.47 * head * canvas.clientHeight / span);
    camera.position.set(0, focus, 5);
    camera.top = span / 2;
    camera.bottom = -camera.top;
    camera.right = camera.top * ratio;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  function requestDraw() {
    if (!disposed && frame == null) frame = requestAnimationFrame(draw);
  }
  const resize = new ResizeObserver(() => {
    renderer.setDrawingBufferSize(canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, 2));
    requestDraw();
  });
  resize.observe(canvas);
  loadMiner().then(detail => {
    if (!disposed && detail) {
      model = detail;
      if (rig) refine(rig, makeMiner(view.player.id, model, view.player.colors, rig.portrait));
      requestDraw();
    }
  });
  return {
    update(next) { view = next; requestDraw(); },
    dispose() {
      disposed = true;
      resize.disconnect();
      cancelAnimationFrame(frame);
      disposeTree(scene);
      renderer.dispose();
    },
  };
}
