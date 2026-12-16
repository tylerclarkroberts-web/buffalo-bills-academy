import { MathUtils } from 'three';
import { lineOfSight } from './stalker.js';
import { poseHeeshee } from './heesheeMesh.js';

const { smoothstep, lerp } = MathUtils;

// The server only numbers the selected guide's five shifts. A guide resting
// at the pool can still intervene. Losing it in a fight ends the protection.
export function bondingGuide(shift) {
  return shift.shaft === '7' && [1, 2, 3, 4, 5].includes(shift.guideTripNumber) &&
    !!shift.bug && !shift.bugStolen && !shift.bugFainted && !shift.mazode;
}

export function defenseLine(name, kind) {
  const what = {
    visitor: 'SENT HIM BACK INTO THE ROCK.',
    heeshee: 'FOUGHT OFF THE HEESHEE.',
    tamperer: 'SAVED YOUR GEIGER.',
    crew: 'SCARED OFF THE CREW.',
  };
  return (name || 'YOUR BUG').toUpperCase() + ' ' + what[kind];
}

// The encounter retires immediately, before a grab or a stolen-bug report.
// Its mesh stays just long enough for the actual guide to knock it back.
// Use the same sprite, including custom guides, without changing its route.
export class GuideDefense {
  constructor(mine, guards = null) {
    // Bonding covers every encounter. Afterwards each theft has a fixed
    // server roll for the active partner. A reload must keep that result.
    this.guards = guards;
    this.mine = mine;
    this.queue = [];
  }

  get ready() {
    const { bugGuide, bugMesh, bugCarried, chasing } = this.mine;
    return !!bugMesh && !bugCarried && !chasing && bugGuide?.armed && !bugGuide.down &&
      (bugGuide.present || bugGuide.state === 'done');
  }

  intercept(kind, foe, model) {
    if (!this.ready || (this.guards && this.guards[kind] !== true)) return false;
    const { pos, yaw } = this.mine;
    const side = foe && (foe.x-pos.x)*Math.cos(yaw) - (foe.z-pos.y)*Math.sin(yaw) < 0 ? -1 : 1;
    this.queue.push({ kind, side, model, age: 0 });
    return true;
  }

  // A short exchange in the lamp's cone, even if the attacker came from
  // behind. Never spin the player's camera or take the controls away. Scale
  // the exchange down in a cramped corner so it stays this side of the rock.
  step(now, dt) {
    const hit = this.queue[0];
    if (!hit) return;
    const { kind, side, model } = hit;
    const mine = this.mine, { pos, yaw, camera, bugMesh: bug } = mine;
    const still = mine.reduce || mine.lowFlash;
    // Let the guard plant, strike and land before it falls back into step.
    hit.age += still ? dt : dt * .62;
    if (!this.ready || hit.age >= 1.14) {
      model.group.visible = false;
      model.group.scale.setScalar(1);
      model.group.rotation.set(0,0,0);
      if (bug && !mine.bugCarried) {
        if (hit.drawOrder != null) bug.mesh.renderOrder = hit.drawOrder;
        bug.group.scale.setScalar(1);
        bug.group.rotation.set(0,yaw,0);
        bug.mesh.rotation.z = 0;
      }
      this.queue.shift();
      return;
    }

    const t = still ? .41 : hit.age;
    const plant = smoothstep(t,0,.24);
    const strike = smoothstep(t,.24,.41);
    const recoil = smoothstep(t,.41,.65);
    const away = smoothstep(t,.55,.99);
    const back = smoothstep(t,.68,1.14);
    const kick = Math.sin(Math.PI * recoil);
    const width = Math.min(1,camera.aspect * 1.44);
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    let scale = 1;
    while (scale > .13 && !lineOfSight(mine.maze.grid,pos.x,pos.y,pos.x+dx*2.68*scale,pos.y+dz*2.68*scale)) scale *= .66;
    const place = (group,x,y,z,size) => {
      group.visible = true;
      group.position.set(x*width,y,-z).multiplyScalar(scale).applyQuaternion(camera.quaternion).add(camera.position);
      group.quaternion.copy(camera.quaternion);
      group.scale.setScalar(size*scale);
    };

    const enemy = model.group;
    const range = lerp(2.64,1.85,plant) + .47*recoil + 2.31*away;
    // This rig normally sets its own floor height. Pose it before fitting
    // it into the available space, especially close to a wall.
    if (kind === 'heeshee') {
      poseHeeshee(model, now, { lunge: plant*(1-recoil), moving: !!away, reduce: still, fan: 1,
        stagger: kick ? { amt: kick, x: side*.51, z: -.7 } : null });
    }
    place(enemy,side*(.17+.46*(1-plant)+.79*away),-1.35+.16*kick,range,1);
    enemy.rotateZ(-side*.134*kick);
    if (kind === 'heeshee') enemy.rotateY(side*Math.PI*away);
    else if (kind === 'tamperer') model.setTurn(away,side*.12*kick);
    else for (const mat of model.mats) mat.opacity = 1-away;

    // Brace on the boot, jump to chest height, bounce off and drop back
    // onto the guide path. Draw above the tamperer's transparent artwork.
    const home = bug.group.position.clone();
    const size = bug.lifesize ? .36 : 1;
    const leap = strike-recoil;
    hit.drawOrder ??= bug.mesh.renderOrder;
    bug.mesh.renderOrder = 8;
    mine.setGuideShown(true);
    place(bug.group,side*(-.29+.42*leap),-.92+.55*plant+.46*leap+.16*kick,1.13+.22*leap,size);
    bug.group.translateY(-bug.mesh.position.y * size * scale);
    if (!still && mine.bugGuide.present) {
      const weight = Math.max(1-plant,back);
      bug.group.position.lerp(home,weight);
      bug.group.scale.setScalar(lerp(size*scale,1,weight));
    }
    bug.mesh.rotation.z = side*(.2*plant-.57*leap+.22*kick)*(1-back);
    if (bug.glow) bug.glow.intensity = still ? .95 : 1.25 + 1.65*leap;
    if (hit.age >= .4 && !hit.landed) {
      hit.landed = true;
      mine.onEvent?.('bug-defense', kind);
    }
  }
}
